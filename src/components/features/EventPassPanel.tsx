"use client";

import { toCanvas } from "qrcode";
import { useEffect, useRef, useState } from "react";
import { toUserMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { getEventPass, type EventPass } from "@/services/attendance";

export function EventPassPanel({ eventId }: { eventId: string }) {
  const { t, formatDate } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pass, setPass] = useState<EventPass | null>(null);
  const [error, setError] = useState("");
  const [drawFailed, setDrawFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getEventPass(eventId)
      .then((p) => !cancelled && setPass(p))
      .catch((e) => !cancelled && setError(toUserMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (!pass || !canvasRef.current) return;
    toCanvas(canvasRef.current, pass.token, { width: 220, margin: 1, errorCorrectionLevel: "M" }).catch(() => setDrawFailed(true));
  }, [pass]);

  if (error) return <p role="alert" className="mt-3 rounded-control border border-clay-200 bg-clay-50 px-3 py-2 text-sm font-semibold text-clay-700">{error}</p>;
  if (drawFailed) return <p role="alert" className="mt-3 rounded-control border border-clay-200 bg-clay-50 px-3 py-2 text-sm font-semibold text-clay-700">{t("pass.drawFail")}</p>;
  if (!pass) return <p role="status" className="mt-3 text-sm text-muted">{t("pass.preparing")}</p>;

  return (
    <div className="mt-3 flex flex-col items-center gap-2 rounded-arch border border-line bg-raised p-5 shadow-card">
      <canvas ref={canvasRef} aria-label={t("pass.qrAria")} />
      <p className="text-center text-sm font-medium text-ink-900">{t("pass.show")}</p>
      <p className="sr-only">{t("pass.srHint")}</p>
      <p className="text-xs font-semibold text-muted">{t("pass.valid", { time: formatDate(pass.expiresAt, { hour: "2-digit", minute: "2-digit" }) })}</p>
    </div>
  );
}