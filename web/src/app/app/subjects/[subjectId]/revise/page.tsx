"use client";

import { use, useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/brand/AppHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { ReviseStep } from "@/components/subject/ReviseStep";
import { Button } from "@/components/ui/button";
import { useSubject, useTopics } from "@/lib/api/hooks";

const RANK = { high: 0, medium: 1, low: 2 } as const;

export default function RevisePage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params);
  const subject = useSubject(subjectId);
  const topics = useTopics(subjectId);
  const [index, setIndex] = useState(0);
  const back = `/app/subjects/${subjectId}`;
  const header = (
    <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject", href: back }, { label: "Revise" }]} />
  );
  const error = topics.error ?? subject.error;
  if (error) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><ErrorState error={error} onRetry={() => void topics.refetch()} /></main></>;
  if (!topics.data) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><div role="status" aria-label="Loading" className="h-48 animate-pulse rounded-2xl bg-chip" /></main></>;

  const weak = topics.data.topics
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.status === "weak")
    .sort((a, b) => RANK[a.t.priority] - RANK[b.t.priority] || a.i - b.i)
    .map(({ t }) => t);

  if (weak.length === 0) {
    return (
      <>{header}
        <main className="mx-auto max-w-3xl px-4 py-8">
          <EmptyState title="Nothing weak right now. Nice." body="Keep practising to stay sharp." action={<Link href={back} className="font-semibold text-accent underline underline-offset-4">Back to subject</Link>} />
        </main>
      </>
    );
  }
  const i = Math.min(index, weak.length - 1);
  return (
    <>{header}
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-bold text-ink">Revise weak topics</h1>
          <p className="text-sm font-semibold text-ink" aria-live="polite">{i + 1} of {weak.length}</p>
        </div>
        <ReviseStep key={weak[i].id} subjectId={subjectId} topic={weak[i]} />
        <div className="flex justify-between">
          <Button variant="outline" disabled={i === 0} onClick={() => setIndex(i - 1)}>Previous</Button>
          <Button variant="outline" disabled={i >= weak.length - 1} onClick={() => setIndex(i + 1)}>Next topic</Button>
        </div>
      </main>
    </>
  );
}
