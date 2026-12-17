"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { useRemediation, useStartQuiz } from "@/lib/api/hooks";
import type { TopicSummary } from "@/lib/api/types";
import { BLOOM_NAMES } from "@/lib/learning/rules";

const SEVERITY = {
  critical: { text: "Critical", dot: "bg-bad" },
  weak: { text: "Weak", dot: "bg-bad" },
  moderate: { text: "Moderate", dot: "bg-hot" },
} as const;

export function ReviseStep({ subjectId, topic }: { subjectId: string; topic: TopicSummary }) {
  const rem = useRemediation(topic.id);
  const start = useStartQuiz();
  const router = useRouter();
  const key = `aura-revise-${topic.id}`;
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  useEffect(() => {
    // Read after mount (no hydration mismatch) and again whenever the topic changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setChecked(JSON.parse(window.sessionStorage.getItem(key) ?? "{}")); } catch { setChecked({}); }
  }, [key]);
  const [requizError, setRequizError] = useState<unknown>(null);
  const tick = (id: string, v: boolean) => setChecked((c) => {
    const n = { ...c, [id]: v };
    try { window.sessionStorage.setItem(key, JSON.stringify(n)); } catch { /* ignore */ }
    return n;
  });
  const base = `/app/subjects/${subjectId}/topics/${topic.id}`;

  if (rem.error) return <ErrorState error={rem.error} onRetry={() => void rem.refetch()} />;
  if (!rem.data) return <div role="status" aria-label="Loading revision" className="h-48 animate-pulse rounded-2xl bg-chip" />;
  const r = rem.data;
  const sev = SEVERITY[r.severity];
  const requiz = async () => {
    if (start.isPending) return;
    setRequizError(null);
    try {
      const s = await start.mutateAsync({ topicId: topic.id, mode: "quiz" });
      router.push(`${base}/quiz/${s.id}`);
    } catch (e) { setRequizError(e); }
  };

  return (
    <article className="space-y-5 rounded-2xl border border-line bg-card p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-2xl font-bold text-ink">{topic.title}</h2>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-bad-bg px-2.5 py-0.5 text-xs font-semibold text-ink">
          <span aria-hidden className={`size-2 rounded-full ${sev.dot}`} />{sev.text}
        </span>
      </header>
      {r.misconception && (
        <blockquote className="rounded-xl border-l-4 border-bad bg-bad-bg p-4 text-ink">
          <p>You answered: {r.misconception}</p>
        </blockquote>
      )}
      <p className="text-ink">{r.explanation}</p>
      <section aria-label="Steps">
        <ul className="space-y-2">
          {r.steps.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-start gap-3 text-ink">
                <input
                  type="checkbox" className="mt-1 size-4 accent-accent" checked={!!checked[s.id]}
                  onChange={(e) => tick(s.id, e.target.checked)}
                />
                <span><span className="font-semibold">{s.title}</span> · {s.description}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
      {requizError != null && <ErrorState error={requizError} onRetry={() => void requiz()} />}
      <div className="flex flex-wrap items-center gap-4">
        <Button className="bg-accent text-on-accent hover:bg-accent/90" disabled={start.isPending} onClick={() => void requiz()}>
          Re-quiz at {BLOOM_NAMES[r.requizLevel]}
        </Button>
        <Link href={`${base}?tab=notes`} className="text-sm font-semibold text-accent underline underline-offset-4">Open the notes</Link>
      </div>
    </article>
  );
}
