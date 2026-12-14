/** Where a tapped push opens: the notification's own page in the reader's language, else the inbox. */
export function pushLink(link: string | null | undefined, locale: "ar" | "en") {
  const safe = typeof link === "string" && link.startsWith("/") && !link.startsWith("//") && !link.includes("\\");
  return `/${locale}${safe ? link : "/notifications"}`;
}

/** Only follow paths on our own site when a push or a link opens the app. */
export function appPath(target: string, origin: string): string | null {
  try {
    const url = new URL(target, origin);
    if (url.origin !== origin) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
