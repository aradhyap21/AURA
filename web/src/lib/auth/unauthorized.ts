import { ApiError } from "@/lib/api/client";

export interface UnauthorizedDeps {
  signOut: () => Promise<void>;
  redirect: (to: string) => void;
  /** The current path with query and hash, for the `next` parameter. */
  currentPath: () => string;
  /** How long further 401s are ignored after one was handled. */
  quietMs?: number;
}

/**
 * Returns an error handler for the QueryClient caches: a 401 (`unauthorized`) signs the user out and sends them to
 * /login?next=<where they were>. It runs once; the many parallel 401s of one page load do not loop.
 */
export function createUnauthorizedHandler(getDeps: () => UnauthorizedDeps | null) {
  let busy = false;
  return (error: unknown): void => {
    if (!(error instanceof ApiError) || error.code !== "unauthorized" || busy) return;
    const deps = getDeps();
    if (!deps) return;
    const path = deps.currentPath();
    if (path.startsWith("/login")) return;
    busy = true;
    void (async () => {
      try {
        await deps.signOut();
      } catch { /* the redirect still happens */ }
      deps.redirect("/login?next=" + encodeURIComponent(path));
      setTimeout(() => { busy = false; }, deps.quietMs ?? 2000);
    })();
  };
}
