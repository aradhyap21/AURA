"use client";

import { use, useRef, useState } from "react";
import Link from "next/link";
import { AppHeader } from "@/components/brand/AppHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { HoursPicker } from "@/components/plan/HoursPicker";
import { PlanStepRow } from "@/components/plan/PlanStepRow";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreatePlan, usePlan, useSubject, useUpdatePlan } from "@/lib/api/hooks";
import { formatMinutes } from "@/lib/format";

export default function PlanPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params);
  const subject = useSubject(subjectId);
  const plan = usePlan(subjectId);
  const create = useCreatePlan();
  const update = useUpdatePlan();
  const [confirm, setConfirm] = useState<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  const back = `/app/subjects/${subjectId}`;

  const header = (
    <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject", href: back }, { label: "Tonight's plan" }]} />
  );
  const error = plan.error ?? subject.error;
  if (error) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><ErrorState error={error} onRetry={() => void plan.refetch()} /></main></>;
  if (plan.data === undefined) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><div role="status" aria-label="Loading plan" className="h-48 animate-pulse rounded-2xl bg-chip" /></main></>;

  const p = plan.data;
  const busy = create.isPending || update.isPending;
  const build = (minutes: number) => create.mutate({ subjectId, minutes });
  const save = (order: string[], steps = p!.steps) =>
    update.mutate({ planId: p!.id, subjectId, steps: steps.map((s) => ({ id: s.id, done: s.done })), order });
  const move = (from: number, to: number) => {
    if (!p || to < 0 || to >= p.steps.length || from === to) return;
    const order = p.steps.map((s) => s.id);
    order.splice(to, 0, order.splice(from, 1)[0]);
    save(order);
  };
  const toggle = (id: string, done: boolean) =>
    save(p!.steps.map((s) => s.id), p!.steps.map((s) => (s.id === id ? { ...s, done } : s)));
  const rebuild = () => {
    if (!p) return;
    if (p.steps.some((s) => s.done)) setConfirm(p.minutes);
    else build(p.minutes);
  };

  let body: React.ReactNode;
  if (!p) {
    body = <HoursPicker onBuild={build} pending={busy} />;
  } else if (p.steps.length === 0) {
    body = (
      <div className="space-y-4">
        <EmptyState title="Nothing to plan" body="Every topic is strong, or there is not enough time for a step. Try more hours." />
        <HoursPicker onBuild={build} pending={busy} label="Rebuild plan" />
      </div>
    );
  } else {
    const planned = p.steps.reduce((a, s) => a + s.minutes, 0);
    body = (
      <div className="space-y-4">
        <p className="text-ink" aria-live="polite">{formatMinutes(planned)} planned of {formatMinutes(p.minutes)}</p>
        <ol className="space-y-2">
          {p.steps.map((s, i) => (
            <PlanStepRow
              key={s.id} step={s} disabled={busy} first={i === 0} last={i === p.steps.length - 1}
              href={`${back}/topics/${s.topicId}`}
              onToggle={(d) => toggle(s.id, d)} onMove={(dir) => move(i, i + dir)}
              onDragStart={() => { dragFrom.current = i; }}
              onDrop={() => { if (dragFrom.current !== null) move(dragFrom.current, i); dragFrom.current = null; }}
            />
          ))}
        </ol>
        <Button variant="outline" disabled={busy} onClick={rebuild}>Rebuild plan</Button>
      </div>
    );
  }

  return (
    <>
      {header}
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-bold text-ink">Tonight&apos;s plan</h1>
          <Link href={back} className="text-sm font-semibold text-accent underline underline-offset-4">Back to subject</Link>
        </div>
        {(create.error || update.error) && <ErrorState error={create.error ?? update.error} onRetry={() => void plan.refetch()} />}
        {body}
      </main>
      <Dialog open={confirm !== null} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rebuild your plan?</DialogTitle>
            <DialogDescription>Some steps are ticked. Rebuilding starts a fresh plan from your current progress.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>Keep current plan</Button>
            <Button className="bg-accent text-on-accent hover:bg-accent/90" onClick={() => { if (confirm !== null) build(confirm); setConfirm(null); }}>Rebuild</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
