import { accentFor } from "@/utils/accent";
import { cn, initials } from "@/utils/format";

const SIZES = { sm: "h-9 w-9 text-xs", md: "h-11 w-11 text-sm", lg: "h-16 w-16 text-xl" } as const;

/** Arch-shaped avatar: photo when available, otherwise initials on an accent tint. */
export function Avatar({ name, src, size = "md", className }: { name: string; src?: string; size?: keyof typeof SIZES; className?: string }) {
  const shape = "rounded-t-full rounded-b-control ring-1 ring-line";
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img loading="lazy" decoding="async" src={src} alt="" className={cn(shape, "object-cover", SIZES[size], className)} />
  ) : (
    <span aria-hidden="true" className={cn(shape, "flex items-center justify-center font-bold", accentFor(name).softBg, accentFor(name).text, SIZES[size], className)}>{initials(name) || "?"}</span>
  );
}
