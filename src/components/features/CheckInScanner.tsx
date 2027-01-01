"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { checkInStudent } from "@/services/attendance";

type Outcome = { kind: "ok"; name: string; repeat: boolean } | { kind: "error"; message: string };
type CameraError = "scan.cameraFail" | "scan.noCamera" | "";

export function CheckInScanner({ eventId }: { eventId: string }) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const busyRef = useRef(false);
  const [active, setActive] = useState(false);
  const [cameraError, setCameraError] = useState<CameraError>("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [count, setCount] = useState(0);

  const handleCode = useCallback(
    async (token: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        const r = await checkInStudent(eventId, token);
        setOutcome({ kind: "ok", name: r.studentName, repeat: r.alreadyCheckedIn });
        if (!r.alreadyCheckedIn) setCount((c) => c + 1);
        navigator.vibrate?.(60);
      } catch (e) {
        setOutcome({ kind: "error", message: toUserMessage(e) });
      } finally {
        // Cool-down so the same QR in front of the camera isn't processed repeatedly.
        setTimeout(() => {
          busyRef.current = false;
        }, 2000);
      }
    },
    [eventId],
  );

  useEffect(() => {
    if (!active) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { willReadFrequently: true });
    if (!video || !canvas || !ctx) return;

    let stopped = false;
    let raf = 0;
    let stream: MediaStream | null = null;

    const tick = () => {
      if (stopped) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        const scale = Math.min(1, 480 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (code?.data) void handleCode(code.data);
      }
      raf = requestAnimationFrame(tick);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        if (stopped) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;
        video.srcObject = s;
        await video.play();
        tick();
      })
      .catch(() => {
        setCameraError("scan.cameraFail");
        setActive(false);
      });

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, handleCode]);

  const start = () => {
    setCameraError("");
    setOutcome(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("scan.noCamera");
      return;
    }
    setActive(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {active ? (
          <Button variant="secondary" onClick={() => setActive(false)}>{t("scan.stop")}</Button>
        ) : (
          <Button onClick={start}>{t("scan.start")}</Button>
        )}
        <span className="text-sm text-muted">{t("scn.countLabel")} <strong>{count}</strong></span>
      </div>

      {cameraError && <p role="alert" className="text-sm text-clay-700">{t(cameraError)}</p>}

      <div className={active ? "overflow-hidden rounded-card bg-ink-900" : "hidden"}>
        <video ref={videoRef} playsInline muted className="mx-auto aspect-square w-full max-w-sm object-cover" />
      </div>
      <canvas ref={canvasRef} className="hidden" />

      <div aria-live="polite">
        {outcome?.kind === "ok" && (
          <p className="rounded-control border border-mint-200 bg-mint-50 p-3 text-sm font-semibold text-mint-700">
            {outcome.repeat ? t("scn.alreadyIn") : t("scn.checkedIn")}{" "}
            <span dir="auto">{outcome.name || t("scn.student")}</span>
          </p>
        )}
        {outcome?.kind === "error" && (
          <p role="alert" className="rounded-control border border-clay-200 bg-clay-50 p-3 text-sm font-semibold text-clay-700">
            {outcome.message}
          </p>
        )}
      </div>
    </div>
  );
}