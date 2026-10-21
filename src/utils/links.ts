/** Only http(s) URLs are ever stored or rendered as links (blocks javascript: and data: URLs). */
export function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Parses lines like "Instagram https://instagram.com/club" into link objects. */
export function parseSocialLinks(text: string): { platform: string; url: string }[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.search(/\s/);
      return i === -1 ? { platform: "Link", url: l } : { platform: l.slice(0, i), url: l.slice(i).trim() };
    })
    .filter((l) => isSafeUrl(l.url));
}

export const socialLinksToText = (links: { platform: string; url: string }[]) => links.map((l) => `${l.platform} ${l.url}`).join("\n");

/** <input type="datetime-local"> helpers (local time ⇄ epoch ms). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}
export const fromLocalInput = (value: string): number => new Date(value).getTime();
