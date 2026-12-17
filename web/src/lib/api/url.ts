/**
 * The backend returns `Source.imageUrl` as `/api/sources/{id}/image?t=...`, relative to the API host.
 * In http mode the API lives on another origin (NEXT_PUBLIC_API_BASE_URL), so a relative URL would hit
 * the web server. Resolve it against the API origin; absolute URLs and mock mode (same origin) pass through.
 */
export function resolveApiUrl(url: string, base: string | undefined = process.env.NEXT_PUBLIC_API_BASE_URL): string {
  if (!url || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.startsWith('data:')) return url;
  if (!base || !/^https?:\/\//i.test(base)) return url; // same-origin API (mock mode or reverse proxy)
  return new URL(url, base).toString();
}
