"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { AppHeader } from "@/components/brand/AppHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { UsageMeter } from "@/components/common/UsageMeter";
import { SubjectCard } from "@/components/subject/SubjectCard";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSubjects } from "@/lib/api/hooks";
import { LIMITS } from "@/lib/learning/limits";
import { rejectionMessage } from "@/lib/learning/limits";

export default function SubjectsPage() {
  const { data, error, isLoading, refetch } = useSubjects();
  const now = new Date();
  const atLimit = (data?.length ?? 0) >= LIMITS.subjects;

  const newButton = (
    <Button asChild={!atLimit} disabled={atLimit} className="bg-accent text-on-accent hover:bg-accent/90">
      {atLimit ? <span><Plus aria-hidden /> New subject</span> : <Link href="/app/subjects/new"><Plus aria-hidden /> New subject</Link>}
    </Button>
  );

  return (
    <>
      <AppHeader crumbs={[{ label: "My subjects" }]} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {isLoading ? (
          <p role="status" className="text-ink">Loading your subjects…</p>
        ) : error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : data && data.length === 0 ? (
          <EmptyState
            title="Add your first subject"
            body="Upload your lecture slides, notes and past papers. AURA will rank what to study first."
            action={<Button asChild className="bg-accent text-on-accent hover:bg-accent/90"><Link href="/app/subjects/new">New subject</Link></Button>}
          />
        ) : data ? (
          <>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl font-bold text-ink">Your subjects</h1>
                <UsageMeter used={data.length} limit={LIMITS.subjects} label="subjects" />
              </div>
              {atLimit ? (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild><span tabIndex={0}>{newButton}</span></TooltipTrigger>
                    <TooltipContent>{rejectionMessage("too_many_subjects")}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : newButton}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((s) => <SubjectCard key={s.id} subject={s} now={now} />)}
            </div>
          </>
        ) : null}
      </main>
    </>
  );
}
