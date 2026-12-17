"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setTokenGetter } from "@/lib/api/client";
import { getSupabase, supabaseEnabled } from "./supabase";

export interface AuthUser { id: string; name: string; email: string }
export interface AuthValue {
  user: AuthUser | null;
  loading: boolean;
  signInWithGoogle(): Promise<void>;
  signInWithEmail(email: string, password: string, mode: "signin" | "signup"): Promise<"confirm" | void>;
  /** True after an explicit sign-out, so RequireAuth does not add a `next` redirect. */
  signedOut: boolean;
  signInDemo(): Promise<void>;
  signOut(): Promise<void>;
  supabaseEnabled: boolean;
}

const DEMO_KEY = "aura-demo-user";
const DEMO_USER: AuthUser = { id: "demo-student", name: "Demo Student", email: "demo@aura.local" };

const AuthContext = createContext<AuthValue | null>(null);

function readDemo(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(DEMO_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

interface SbSession { access_token: string; user: { id: string; email?: string; user_metadata?: { name?: string; full_name?: string } } }
const fromSession = (s: SbSession | null): AuthUser | null =>
  s ? { id: s.user.id, email: s.user.email ?? "", name: s.user.user_metadata?.full_name ?? s.user.user_metadata?.name ?? s.user.email ?? "Student" } : null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const enabled = supabaseEnabled();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const userRef = useRef<AuthUser | null>(null);
  const tokenRef = useRef<string | null>(null);

  const apply = useCallback((u: AuthUser | null, token: string | null) => {
    userRef.current = u;
    tokenRef.current = token;
    setUser(u);
    if (u) setSignedOut(false); // any applied session (e.g. after Google OAuth) ends the explicit-sign-out state
  }, []);

  // Token getter is registered synchronously so children's first requests are authorised.
  // eslint-disable-next-line react-hooks/refs -- the getter only reads the ref lazily, at request time
  setTokenGetter(async () => {
    if (tokenRef.current) return tokenRef.current;
    const demo = typeof window === "undefined" ? null : readDemo();
    return demo ? `demo.${demo.id}` : null;
  });

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      try {
        const demo = readDemo();
        if (demo) apply(demo, `demo.${demo.id}`);
        else if (enabled) {
          const sb = await getSupabase();
          const { data } = await sb.auth.getSession();
          const s = data.session as SbSession | null;
          apply(fromSession(s), s?.access_token ?? null);
          const sub = sb.auth.onAuthStateChange((_e, session) => {
            if (readDemo()) return;
            const ss = session as SbSession | null;
            apply(fromSession(ss), ss?.access_token ?? null);
          });
          unsub = () => sub.data.subscription.unsubscribe();
        }
      } catch {
        apply(null, null); // Supabase failed: fall back to signed-out
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; unsub?.(); };
  }, [enabled, apply]);

  const value = useMemo<AuthValue>(() => ({
    user, loading, signedOut, supabaseEnabled: enabled,
    async signInDemo() {
      window.localStorage.setItem(DEMO_KEY, JSON.stringify(DEMO_USER));
      setSignedOut(false);
      apply(DEMO_USER, `demo.${DEMO_USER.id}`);
    },
    async signInWithGoogle() {
      if (!enabled) return;
      const sb = await getSupabase();
      await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.href } });
    },
    async signInWithEmail(email, password, mode) {
      if (!enabled) return;
      const sb = await getSupabase();
      const { data, error } = mode === "signup"
        ? await sb.auth.signUp({ email, password })
        : await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const s = data.session as SbSession | null;
      apply(fromSession(s), s?.access_token ?? null);
      if (mode === "signup" && !s) return "confirm";
      setSignedOut(false);
    },
    async signOut() {
      setSignedOut(true);
      try { window.localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
      if (enabled) await (await getSupabase()).auth.signOut();
      apply(null, null);
    },
  }), [user, loading, signedOut, enabled, apply]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, signedOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (loading || user || signedOut) return;
    // Read the query and hash from the location at redirect time. (useSearchParams would need a Suspense
    // boundary, which breaks prerendering when the app renders without the mock boot gate, i.e. in http mode.)
    const next = pathname + window.location.search + window.location.hash;
    router.replace("/login?next=" + encodeURIComponent(next));
  }, [loading, user, signedOut, router, pathname]);
  if (loading || !user) {
    return (
      <div role="status" aria-label="Loading" className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
      </div>
    );
  }
  return <>{children}</>;
}
