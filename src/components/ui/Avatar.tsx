import { accentFor } from "@/utils/accent";
import { cn, initials } from "@/utils/format";

const SIZES = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-16 w-16 text-xl" } as const;

/** Photo when available (only http/https URLs are accepted by the profile form), otherwise initials. */
export function Avatar({ name, src, size = "md", className }: { name: string; src?: string; size?: keyof typeof SIZES; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn("rounded-full object-cover ring-2 ring-white", SIZES[size], className)} />
  ) : (
    <span aria-hidden="true" className={cn("flex items-center justify-center rounded-full font-bold ring-2 ring-white", accentFor(name).softBg, accentFor(name).text, SIZES[size], className)}>{initials(name) || "?"}</span>
  );
}