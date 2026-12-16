"use client";

import { use, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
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
import type { Plan } from "@/lib/api/types";

export default function PlanPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = use(params);
  const qc = useQueryClient();
  const subject = useSubject(subjectId);
  const plan = usePlan(subjectId);
  const create = useCreatePlan();
  const update = useUpdatePlan();
  const [rebuildOpen, setRebuildOpen] = useState(false);
  const [over, setOver] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const dragFrom = useRef<number | null>(null);
  const lastAction = useRef<(() => void) | null>(null);
  const focusAfter = useRef<{ id: string; dir: -1 | 1 } | null>(null);
  const back = `/app/subjects/${subjectId}`;
  const locked = create.isPending || update.isPending || plan.isFetching;
  const latest = () => qc.getQueryData<Plan | null>(["plan", subjectId]);

  useEffect(() => {
    const f = focusAfter.current;
    if (!f || locked || !plan.data) return;
    focusAfter.current = null;
    const i = plan.data.steps.findIndex((s) => s.id === f.id);
    if (i < 0) return;
    const dir = (f.dir === -1 ? i === 0 : i === plan.data.steps.length - 1) ? (f.dir === -1 ? "down" : "up") : (f.dir === -1 ? "up" : "down");
    document.querySelector<HTMLElement>(`[data-step-id="${f.id}"] [data-move="${dir}"]`)?.focus();
    setAnnounce(`Moved to position ${i + 1} of ${plan.data.steps.length}`);
  }, [locked, plan.data]);

  const header = (
    <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject", href: back }, { label: "Tonight's plan" }]} />
  );
  const mutationError = create.error ?? update.error;
  const error = plan.error ?? subject.error;
  if (error) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><ErrorState error={error} onRetry={() => void plan.refetch()} /></main></>;
  if (plan.data === undefined) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><div role="status" aria-label="Loading plan" className="h-48 animate-pulse rounded-2xl bg-chip" /></main></>;

  const p = plan.data;
  const build = (minutes: number) => {
    if (locked) return;
    const run = () => create.mutate({ subjectId, minutes });
    lastAction.current = run;
    run();
  };
  const save = (order: string[], steps: { id: string; done: boolean }[]) => {
    const cur = latest();
    if (!cur) return;
    const run = () => update.mutate({ planId: cur.id, subjectId, steps, order });
    lastAction.current = run;
    run();
  };
  const move = (from: number, to: number) => {
    const cur = latest();
    if (locked || !cur || to < 0 || to >= cur.steps.length || from === to) return;
    const order = cur.steps.map((s) => s.id);
    const id = order[from];
    order.splice(to, 0, order.splice(from, 1)[0]);
    focusAfter.current = { id, dir: to < from ? -1 : 1 };
    save(order, cur.steps.map((s) => ({ id: s.id, done: s.done })));
  };
  const toggle = (id: string, done: boolean) => {
    const cur = latest();
    if (locked || !cur) return;
    save(cur.steps.map((s) => s.id), cur.steps.map((s) => ({ id: s.id, done: s.id === id ? done : s.done })));
  };

  let body: React.ReactNode;
  if (!p) {
    body = <HoursPicker onBuild={build} pending={locked} />;
  } else if (p.steps.length === 0) {
    body = (
      <div className="space-y-4">
        <EmptyState title="Nothing to plan" body="Every topic is strong, or there is not enough time for a step. Try more hours." />
        <HoursPicker onBuild={build} pending={locked} label="Rebuild plan" initialMinutes={p.minutes} />
      </div>
    );
  } else {
    const planned = p.steps.reduce((a, s) => a + s.minutes, 0);
    body = (
      <div className="space-y-4">
        <p className="text-ink" data-testid="plan-total" data-planned={planned}>{formatMinutes(planned)} planned of {formatMinutes(p.minutes)}</p>
        <ol className="space-y-2" aria-label="Plan steps">
          {p.steps.map((s, i) => (
            <PlanStepRow
              key={s.id} step={s} locked={locked} over={over === i} first={i === 0} last={i === p.steps.length - 1}
              href={`${back}/topics/${s.topicId}`}
              onToggle={(d) => toggle(s.id, d)} onMove={(dir) => move(i, i + dir)}
              onDragStart={() => { dragFrom.current = i; }}
              onDragOver={() => { if (dragFrom.current !== null && over !== i) setOver(i); }}
              onDragEnd={() => { dragFrom.current = null; setOver(null); }}
              onDrop={() => { if (dragFrom.current !== null) move(dragFrom.current, i); dragFrom.current = null; setOver(null); }}
            />
          ))}
        </ol>
        <p role="status" aria-live="polite" className="sr-only">{announce}</p>
        <Button variant="outline" aria-disabled={locked || undefined} onClick={() => { if (!locked) setRebuildOpen(true); }}>Rebuild plan</Button>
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
        {mutationError && <ErrorState error={mutationError} onRetry={() => { if (lastAction.current) lastAction.current(); else void plan.refetch(); }} />}
        {body}
      </main>
      <Dialog open={rebuildOpen} onOpenChange={setRebuildOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rebuild your plan?</DialogTitle>
            <DialogDescription>
              {p?.steps.some((s) => s.done) ? "Some steps are ticked. Rebuilding starts a fresh plan from your current progress." : "This starts a fresh plan from your current progress."}
            </DialogDescription>
          </DialogHeader>
          <HoursPicker key={p?.minutes} initialMinutes={p?.minutes} label="Rebuild" onBuild={(m) => { setRebuildOpen(false); build(m); }} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRebuildOpen(false)}>Keep current plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
