// The anti-fluff rule: one_liner and customer_description decide whether the AI can say anything
// specific, so they are protected by a cheap string check (client and server), never a model call.

const EMPTY_PHRASES = [
  // English
  "changing the future", "change the future", "revolutionary platform", "revolutionizing", "revolutionising",
  "leading solution", "leading platform", "innovative solution", "innovative platform", "disrupting",
  "game changer", "game-changing", "next generation", "next-generation", "cutting-edge solution",
  "world-class", "one-stop shop", "empowering the future", "the future of",
  // Arabic
  "نغير المستقبل", "نغيّر المستقبل", "تغيير المستقبل", "منصة ثورية", "منصة رائدة", "حل رائد", "حلول رائدة",
  "حلول مبتكرة", "حل مبتكر", "منصة مبتكرة", "نحدث ثورة", "ثورة في", "الجيل القادم", "مستقبل أفضل", "رواد في",
];

export const MIN_WORDS = 6;

export function wordCount(text: string) {
  return text.trim().split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** Normalise Arabic letter variants so "منصّة" and "منصة" match the same phrase. */
function normalise(text: string) {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

const NORMALISED_PHRASES = EMPTY_PHRASES.map(normalise);

export type FluffIssue = "too_short" | "empty_phrase";

/** Returns null when the text reads as concrete, else the reason it was rejected. */
export function fluffIssue(text: string): { issue: FluffIssue; phrase?: string } | null {
  if (wordCount(text) < MIN_WORDS) return { issue: "too_short" };
  const normalised = normalise(text);
  const hit = NORMALISED_PHRASES.findIndex((p) => normalised.includes(p));
  if (hit >= 0) return { issue: "empty_phrase", phrase: EMPTY_PHRASES[hit] };
  return null;
}
