"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/auth";
import { safeNext } from "@/lib/auth/safeNext";
import { demoLoginEnabled } from "@/lib/auth/demo";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

function LoginForm() {
  const { user, loading, supabaseEnabled, signInWithGoogle, signInWithEmail, signInDemo } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) router.replace(next);
  }, [loading, user, next, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const r = await signInWithEmail(email, password, mode);
      if (r === "confirm") setNotice("Check your email to confirm your account, then sign in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in. Try again.");
    }
  }

  const google = (
    <Button variant="outline" className="w-full" disabled={!supabaseEnabled} onClick={() => void signInWithGoogle()}>
      Continue with Google
    </Button>
  );

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 shadow-sm">
        <div className="mb-6 text-center">
          <Logo />
          <h1 className="mt-3 font-display text-2xl font-bold text-ink">Sign in to <em className="text-accent">AURA</em></h1>
          <p className="mt-1 text-sm text-ink/80">Pick up where you left off.</p>
        </div>
        <div className="space-y-3">
          {supabaseEnabled ? google : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild><span tabIndex={0} className="block">{google}</span></TooltipTrigger>
                <TooltipContent>Google sign-in needs Supabase to be configured</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {supabaseEnabled && (
            <form onSubmit={submit} className="space-y-3">
              <label className="block text-sm text-ink">Email
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
              </label>
              <label className="block text-sm text-ink">Password
                <Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
              </label>
              {notice && <p role="status" className="text-sm text-ink">{notice}</p>}
              {error && <p role="alert" className="text-sm text-bad">{error}</p>}
              <Button type="submit" className="w-full bg-accent text-on-accent hover:bg-accent/90">
                {mode === "signin" ? "Sign in" : "Create account"}
              </Button>
              <button type="button" className="w-full text-sm text-ink underline underline-offset-4"
                onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
                {mode === "signin" ? "New here? Create account" : "Have an account? Sign in"}
              </button>
            </form>
          )}
          {demoLoginEnabled() && (
            <Button className="w-full bg-accent text-on-accent hover:bg-accent/90" onClick={async () => { await signInDemo(); router.replace(next); }}>
              Try the demo
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
