"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { AppHeader } from "@/components/brand/AppHeader";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDeleteAccount, useDeleteSubject, useSubjects } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth/auth";
import type { Subject } from "@/lib/api/types";

const THEMES = [["system", "System"], ["light", "Light"], ["dark", "Dark"]] as const;
const card = "space-y-3 rounded-2xl border border-line bg-card p-6";

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const { theme, setTheme } = useTheme();
  const subjects = useSubjects();
  const delSubject = useDeleteSubject();
  const delAccount = useDeleteAccount();
  const [target, setTarget] = useState<Subject | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [failed, setFailed] = useState<unknown>(null);
  const [subjectError, setSubjectError] = useState<unknown>(null);

  const confirmSubject = async () => {
    if (!target) return;
    setSubjectError(null);
    try { await delSubject.mutateAsync(target.id); setTarget(null); } catch (e) { setSubjectError(e); }
  };
  const doSignOut = async () => {
    try { await signOut(); } catch (e) { console.error("sign-out failed", e); }
    router.replace("/");
  };
  const confirmAccount = async () => {
    try {
      await delAccount.mutateAsync();
    } catch (e) { setFailed(e); setAccountOpen(false); return; }
    await qc.cancelQueries();
    qc.clear();
    try {
      await signOut(); // sets the explicit sign-out flag first
    } catch (e) {
      console.error("sign-out failed after account deletion", e);
    } finally {
      router.replace("/");
    }
  };

  return (
    <>
      <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: "Settings" }]} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <h1 className="font-display text-3xl font-bold text-ink">Settings</h1>
        {failed != null && <ErrorState error={failed} />}

        <section aria-labelledby="appearance" className={card}>
          <h2 id="appearance" className="font-display text-xl font-bold text-ink">Appearance</h2>
          <div role="radiogroup" aria-labelledby="appearance" className="flex flex-wrap gap-4">
            {THEMES.map(([v, label]) => (
              <label key={v} className="flex cursor-pointer items-center gap-2 text-ink">
                <input type="radio" name="theme" className="size-4 accent-accent" checked={theme === v} onChange={() => setTheme(v)} />
                {label}
              </label>
            ))}
          </div>
        </section>

        <section aria-labelledby="account" className={card}>
          <h2 id="account" className="font-display text-xl font-bold text-ink">Account</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ink">
            <dt className="text-muted">Name</dt><dd>{user?.name}</dd>
            <dt className="text-muted">Email</dt><dd>{user?.email}</dd>
          </dl>
          <Button variant="outline" onClick={() => void doSignOut()}>Sign out</Button>
        </section>

        <section aria-labelledby="subjects" className={card}>
          <h2 id="subjects" className="font-display text-xl font-bold text-ink">Your subjects</h2>
          {subjects.error ? <ErrorState error={subjects.error} onRetry={() => void subjects.refetch()} />
            : !subjects.data ? <div role="status" aria-label="Loading subjects" className="h-12 animate-pulse rounded-xl bg-chip" />
            : subjects.data.length === 0 ? <p className="text-ink">No subjects yet.</p>
            : (
              <ul className="divide-y divide-line">
                {subjects.data.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-ink">
                    <span>{s.name}</span>
                    <Button variant="outline" size="sm" aria-label={`Delete ${s.name}`} onClick={() => setTarget(s)}>Delete</Button>
                  </li>
                ))}
              </ul>
            )}
        </section>

        <section aria-labelledby="danger" className="space-y-3 rounded-2xl border border-bad bg-card p-6">
          <h2 id="danger" className="font-display text-xl font-bold text-ink">Danger zone</h2>
          <p className="text-ink">Deleting your account removes every subject, file and bit of progress.</p>
          <Button variant="outline" className="border-bad" onClick={() => { setTyped(""); setAccountOpen(true); }}>Delete account</Button>
        </section>
      </main>

      <Dialog open={!!target} onOpenChange={(o) => { if (!o) { setTarget(null); setSubjectError(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {target?.name}?</DialogTitle>
            <DialogDescription>Delete {target?.name}? This removes its files, topics and progress. This can&apos;t be undone.</DialogDescription>
          </DialogHeader>
          {subjectError != null && <ErrorState error={subjectError} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setTarget(null); setSubjectError(null); }}>Cancel</Button>
            <Button disabled={delSubject.isPending} variant="outline" className="border-2 border-bad" onClick={() => void confirmSubject()}>Delete subject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>This can&apos;t be undone. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <label className="block text-sm text-ink">
            Type DELETE to confirm
            <Input className="mt-1" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAccountOpen(false)}>Cancel</Button>
            <Button disabled={typed.trim() !== "DELETE" || delAccount.isPending} variant="outline" className="border-2 border-bad" onClick={() => void confirmAccount()}>Delete my account</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
