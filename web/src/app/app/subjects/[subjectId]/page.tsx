"use client";

import { use, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { AppHeader } from "@/components/brand/AppHeader";
import { ErrorState } from "@/components/common/ErrorState";
import { NeedsWorkCard } from "@/components/subject/NeedsWorkCard";
import { PlanCard } from "@/components/subject/PlanCard";
import { RankingNotice, useStableRanking } from "@/components/subject/RankingNotice";
import { SubjectHeader } from "@/components/subject/SubjectHeader";
import { TopicList } from "@/components/subject/TopicList";
import { ProcessingPanel } from "@/components/upload/ProcessingPanel";
import { useFiles, usePlan, useSubject, useTopics } from "@/lib/api/hooks";
import { examCountdown } from "@/lib/format";

export default function SubjectPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params);
  const subject = useSubject(subjectId);
  const topics = useTopics(subjectId);
  const files = useFiles(subjectId);
  const plan = usePlan(subjectId);
  const { view: data, stale, refresh } = useStableRanking(topics.data);
  const qc = useQueryClient();
  // Files finishing processing can add topics or bump the ranking, so refresh topics when the number of done files changes.
  const doneCount = files.data?.filter((f) => f.stage === "done").length;
  useEffect(() => {
    if (doneCount !== undefined) void qc.invalidateQueries({ queryKey: ["topics", subjectId] });
  }, [doneCount, qc, subjectId]);
  const [view, setView] = useState<"priority" | "unit">("priority");

  const countdown = subject.data ? examCountdown(subject.data.examDate, new Date()) : null;
  const header = (
    <AppHeader
      crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject" }]}
      slot={countdown ? <span className="inline-flex items-center gap-1.5 rounded-full bg-hot-bg px-3 py-1 text-xs font-semibold text-ink"><span aria-hidden className="size-2 rounded-full bg-hot" />{countdown}</span> : undefined}
    />
  );

  const error = subject.error ?? topics.error ?? files.error;
  if (error) return <>{header}<main className="mx-auto max-w-6xl px-4 py-8"><ErrorState error={error} onRetry={() => { void subject.refetch(); void topics.refetch(); void files.refetch(); }} /></main></>;

  const fileList = files.data ?? [];
  const loading = !data || !files.data;
  const noTopics = !!data && data.topics.length === 0;
  const allFailed = fileList.length > 0 && fileList.every((f) => f.stage === "failed");
  const anyProcessing = fileList.some((f) => f.stage !== "done" && f.stage !== "failed");

  let body: React.ReactNode;
  if (loading) {
    body = <div role="status" aria-label="Loading topics" className="space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-chip" />)}</div>;
  } else if (noTopics && anyProcessing) {
    body = (
      <div className="space-y-4">
        <p role="status" className="rounded-2xl border border-line bg-card p-5 text-ink">Reading your files… topics will appear here as soon as the first files finish.</p>
        <ProcessingPanel subjectId={subjectId} />
      </div>
    );
  } else if (noTopics && allFailed) {
    body = (
      <div role="alert" className="space-y-3 rounded-2xl border border-line bg-bad-bg p-6 text-ink">
        <h2 className="font-display text-xl font-bold">We couldn&apos;t read any of your files</h2>
        <p>Retry them or add different files.</p>
        <Link href={`/app/subjects/${subjectId}/files`} className="inline-block font-semibold text-accent underline underline-offset-4">Retry or add more files</Link>
      </div>
    );
  } else if (noTopics) {
    body = (
      <p className="rounded-2xl border border-dashed border-line bg-card p-5 text-ink">
        No topics yet. <Link href={`/app/subjects/${subjectId}/files`} className="font-semibold text-accent underline underline-offset-4">Add files</Link> to get started.
      </p>
    );
  } else {
    body = (
      <div className="space-y-6">
        {stale && <RankingNotice onRefresh={refresh} />}
        <TopicList data={data} view={view} />
      </div>
    );
  }

  return (
    <>
      {header}
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <SubjectHeader
            subjectId={subjectId} subject={subject.data} count={data?.topics.length ?? 0} files={fileList}
            hasUnits={(data?.units.length ?? 0) > 0} view={view} onView={setView}
          />
          {body}
        </div>
        <aside className="space-y-4">
          <PlanCard subjectId={subjectId} plan={plan.data} />
          {data && <NeedsWorkCard subjectId={subjectId} topics={data.topics} />}
        </aside>
      </main>
    </>
  );
}
