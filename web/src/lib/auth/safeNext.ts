/** Returns a same-origin path (path + search + hash) from an untrusted `next` value, else "/app". */
export function safeNext(n: string | null | undefined): string {
  const fallback = "/app";
  if (!n || !n.startsWith("/") || n.startsWith("//")) return fallback;
  if (n.includes("\\") || /[\u0000-\u001f\u007f]/.test(n) || /%(0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(n.slice(0, 8))) return fallback;
  try {
    const origin = window.location.origin;
    const u = new URL(n, origin);
    if (u.origin !== origin) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
