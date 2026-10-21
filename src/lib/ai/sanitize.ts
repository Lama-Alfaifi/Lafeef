const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g; // tashkeel + tatweel

function normalizeDigits(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)) // Arabic-Indic
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0)); // Persian
}

/** Western digits and no diacritics, so Arabic text can be matched reliably. */
export function normalizeArabicText(s: string): string {
  return normalizeDigits(s).replace(ARABIC_DIACRITICS, "");
}

// Spelling variants that people mix freely when typing Arabic names.
const VARIANTS: Record<string, string> = {
  "أ": "[أإآا]", "إ": "[أإآا]", "آ": "[أإآا]", "ا": "[أإآا]",
  "ى": "[يى]", "ي": "[يى]",
  "ة": "[ةه]", "ه": "[ةه]",
};

function namePattern(part: string): string {
  return [...part].map((ch) => VARIANTS[ch] ?? ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("");
}

/**
 * Best-effort PII removal for free-text feedback before it reaches the LLM.
 * Not a guarantee: it complements aggregation and the minimum-response threshold.
 */
export function sanitizeFeedback(text: string, knownNames: string[] = []): string {
  let out = normalizeArabicText(text)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/(?:\+?\d[\s-]?){8,15}/g, "[phone]")
    .replace(/https?:\/\/\S+/g, "[link]");
  for (const name of knownNames) {
    const parts = normalizeArabicText(name).split(/\s+/).filter((p) => p.length > 2);
    for (const p of parts) {
      // Unicode-aware boundaries (\b does not work for Arabic) + optional attached prefix letters (و ف ب ل ك).
      const re = new RegExp(`(?<![\\p{L}\\p{N}])[وفبلك]{0,2}${namePattern(p)}(?![\\p{L}\\p{N}])`, "giu");
      out = out.replace(re, "[name]");
    }
  }
  return out.trim().slice(0, 500);
}

/** Prepare a shuffled, de-linked list of comments so order cannot identify a student. */
export function prepareComments(raw: string[], knownNames: string[] = []): string[] {
  const cleaned = raw.map((t) => sanitizeFeedback(t, knownNames)).filter((t) => t.length >= 3);
  for (let i = cleaned.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cleaned[i], cleaned[j]] = [cleaned[j]!, cleaned[i]!];
  }
  return cleaned;
}