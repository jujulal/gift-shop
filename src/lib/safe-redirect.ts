/** Returns `next` only if it is a same-origin relative path, otherwise `fallback`. Blocks //host, /\host and schemes. */
export function safeNext(v: unknown, fallback: string): string {
  if (typeof v !== "string" || !v.startsWith("/")) return fallback;
  if (/[\\\s]/.test(v) || v.startsWith("//")) return fallback;
  try {
    const u = new URL(v, "http://local.invalid");
    if (u.origin !== "http://local.invalid") return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
