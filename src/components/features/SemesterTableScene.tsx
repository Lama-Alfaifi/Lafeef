import { cn } from "@/utils/format";

/**
 * Original scene drawn from Lafeef itself: club members gathered at one
 * shared table under the week's timetable. Flat slate/brick/chalk shapes
 * only; the timetable blocks carry the weekly rhythm, not decoration.
 */
export function SemesterTableScene({ label, className }: { label: string; className?: string }) {
  const days = [0, 1, 2, 3, 4];
  const blocks: { x: number; y: number; w: number; fill: string }[] = [
    { x: 36, y: 64, w: 64, fill: "#2f3e50" },
    { x: 124, y: 96, w: 64, fill: "#8a3527" },
    { x: 212, y: 52, w: 64, fill: "#4a6b4f" },
    { x: 300, y: 112, w: 64, fill: "#b27a2a" },
    { x: 388, y: 72, w: 64, fill: "#2f3e50" },
    { x: 36, y: 140, w: 64, fill: "#d8dee4" },
    { x: 212, y: 132, w: 64, fill: "#ead9d2" },
    { x: 388, y: 152, w: 64, fill: "#dfe7dc" },
  ];
  const people: { x: number; head: string; body: string }[] = [
    { x: 92, head: "#2f3e50", body: "#2f3e50" },
    { x: 168, head: "#8a3527", body: "#46586a" },
    { x: 244, head: "#2f3e50", body: "#8a3527" },
    { x: 320, head: "#46586a", body: "#2f3e50" },
    { x: 396, head: "#8a3527", body: "#4a6b4f" },
  ];
  return (
    <svg viewBox="0 0 488 340" role="img" aria-label={label} className={cn("h-auto w-full", className)}>
      <rect x="12" y="12" width="464" height="196" fill="#ffffff" stroke="#d6d9d4" />
      {days.map((d) => (
        <g key={d}>
          <line x1={100 + d * 88} y1="12" x2={100 + d * 88} y2="208" stroke="#e3e6e1" />
          <circle cx={68 + d * 88} cy="34" r="4" fill={d === 2 ? "#8a3527" : "#a9b4bf"} />
        </g>
      ))}
      <line x1="12" y1="46" x2="476" y2="46" stroke="#1f2328" strokeWidth="2" />
      {blocks.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height="26" fill={b.fill} />
          <line x1={b.x + 8} y1={b.y + 13} x2={b.x + b.w - 14} y2={b.y + 13} stroke="#f5f5f1" strokeWidth="3" strokeLinecap="square" opacity="0.85" />
        </g>
      ))}
      {/* Attendance stamp on the week's table. */}
      <g transform="rotate(-6 420 176)">
        <rect x="392" y="160" width="56" height="30" fill="none" stroke="#8a3527" strokeWidth="2" />
        <path d="m404 175 8 8 16-16" fill="none" stroke="#8a3527" strokeWidth="3" strokeLinecap="square" />
      </g>
      {/* Members at the shared table line. */}
      {people.map((p) => (
        <g key={p.x}>
          <circle cx={p.x} cy="252" r="13" fill={p.head} />
          <path d={`M${p.x - 20} 306c0-24 9-38 20-38s20 14 20 38`} fill={p.body} />
        </g>
      ))}
      <line x1="36" y1="306" x2="452" y2="306" stroke="#8a3527" strokeWidth="4" />
      <line x1="72" y1="306" x2="72" y2="330" stroke="#2f3e50" strokeWidth="4" />
      <line x1="416" y1="306" x2="416" y2="330" stroke="#2f3e50" strokeWidth="4" />
      {/* Papers and a cup on the table. */}
      <rect x="150" y="292" width="44" height="12" fill="#ffffff" stroke="#c9cec9" transform="rotate(-3 172 298)" />
      <rect x="292" y="292" width="44" height="12" fill="#ffffff" stroke="#c9cec9" transform="rotate(2 314 298)" />
      <path d="M238 284h16l-2 20h-12z" fill="#b27a2a" />
    </svg>
  );
}

/** Small week-rhythm strip: seven day cells, filled where activity lands. */
export function WeekRhythm({ active, label }: { active: number[]; label: string }) {
  return (
    <span role="img" aria-label={label} className="inline-flex items-end gap-1" dir="ltr">
      {[0, 1, 2, 3, 4, 5, 6].map((d) => (
        <span key={d} aria-hidden="true" className={active.includes(d) ? "w-2 bg-brass-700" : "w-2 bg-line"} style={{ height: active.includes(d) ? 18 : 10 }} />
      ))}
    </span>
  );
}
