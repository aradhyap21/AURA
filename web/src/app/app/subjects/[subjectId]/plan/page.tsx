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

type Intent =
  | { kind: "toggle"; stepId: string; done: boolean }
  | { kind: "move"; stepId: string; dir: -1 | 1 }
  | { kind: "moveTo"; stepId: string; targetId: string }
  | { kind: "create"; minutes: number };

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
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState<unknown>(null);
  const [focusReq, setFocusReq] = useState<{ id: string; dir: -1 | 1 } | null>(null);
  const dragFrom = useRef<number | null>(null);
  const queue = useRef<Intent[]>([]);
  const running = useRef(false);
  const paused = useRef(false);
  const [waiting, setWaiting] = useState(0);
  const back = `/app/subjects/${subjectId}`;
  const latest = () => qc.getQueryData<Plan | null>(["plan", subjectId]);

  useEffect(() => {
    if (!focusReq) return;
    const cur = qc.getQueryData<Plan | null>(["plan", subjectId]);
    const i = cur?.steps.findIndex((s) => s.id === focusReq.id) ?? -1;
    if (!cur || i < 0) return;
    const atEnd = focusReq.dir === -1 ? i === 0 : i === cur.steps.length - 1;
    const want = (focusReq.dir === -1) !== atEnd ? "up" : "down";
    document.querySelector<HTMLElement>(`[data-step-id="${focusReq.id}"] [data-move="${want}"]`)?.focus();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnnounce(`Moved to position ${i + 1} of ${cur.steps.length}`);
  }, [focusReq, qc, subjectId]);

  /** Runs one intent against the latest cached plan. Returns after the save and refetch settle. */
  const perform = async (it: Intent) => {
    if (it.kind === "create") { await create.mutateAsync({ subjectId, minutes: it.minutes }); return; }
    const cur = latest();
    if (!cur) return;
    const ids = cur.steps.map((s) => s.id);
    const from = ids.indexOf(it.stepId);
    if (from < 0) return;
    let order = ids;
    let steps = cur.steps.map((s) => ({ id: s.id, done: s.done }));
    if (it.kind === "toggle") {
      steps = steps.map((s) => (s.id === it.stepId ? { ...s, done: it.done } : s));
    } else {
      const to = it.kind === "move" ? from + it.dir : ids.indexOf(it.targetId);
      if (to < 0 || to >= ids.length || to === from) return;
      order = [...ids];
      order.splice(to, 0, order.splice(from, 1)[0]);
    }
    await update.mutateAsync({ planId: cur.id, subjectId, steps, order });
    if (it.kind !== "toggle") setFocusReq({ id: it.stepId, dir: order.indexOf(it.stepId) < from ? -1 : 1 });
  };

  const drain = async () => {
    if (running.current || paused.current) return;
    running.current = true;
    setBusy(true);
    while (queue.current.length && !paused.current) {
      const it = queue.current[0];
      try { await perform(it); queue.current.shift(); setWaiting(queue.current.length); } catch (e) {
        paused.current = true; // keep the failed intent at the head, plus everything queued after it
        setWaiting(queue.current.length);
        setFocusReq(null);
        setMutationError(e);
        if (it.kind === "move" || it.kind === "moveTo") setAnnounce("Couldn't move the step.");
      }
    }
    running.current = false;
    setBusy(false);
  };
  const enqueue = (it: Intent) => {
    queue.current.push(it);
    setWaiting(queue.current.length);
    if (!paused.current) setMutationError(null);
    void drain();
  };
  const retry = async () => {
    await plan.refetch(); // payloads are rebuilt from the refetched plan as each intent runs
    setMutationError(null);
    paused.current = false;
    void drain();
  };

  const header = (
    <AppHeader crumbs={[{ label: "My subjects", href: "/app" }, { label: subject.data?.name ?? "Subject", href: back }, { label: "Tonight's plan" }]} />
  );
  const error = plan.error ?? subject.error;
  if (error) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><ErrorState error={error} onRetry={() => void plan.refetch()} /></main></>;
  if (plan.data === undefined) return <>{header}<main className="mx-auto max-w-3xl px-4 py-8"><div role="status" aria-label="Loading plan" className="h-48 animate-pulse rounded-2xl bg-chip" /></main></>;

  const p = plan.data;
  const build = (minutes: number) => enqueue({ kind: "create", minutes });

  let body: React.ReactNode;
  if (!p) {
    body = <HoursPicker onBuild={build} pending={busy} />;
  } else if (p.steps.length === 0) {
    body = (
      <div className="space-y-4">
        <EmptyState title="Nothing to plan" body="Every topic is strong, or there is not enough time for a step. Try more hours." />
        <HoursPicker onBuild={build} pending={busy} label="Rebuild plan" initialMinutes={p.minutes} />
      </div>
    );
  } else {
    const planned = p.steps.reduce((a, s) => a + s.minutes, 0);
    body = (
      <div className="space-y-4">
        <p className="text-ink" data-testid="plan-total-minutes" data-planned={planned}>{formatMinutes(planned)} planned of {formatMinutes(p.minutes)}</p>
        <ol className="space-y-2" aria-label="Plan steps" onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}>
          {p.steps.map((s, i) => (
            <PlanStepRow
              key={s.id} step={s} over={over === i} first={i === 0} last={i === p.steps.length - 1}
              href={`${back}/topics/${s.topicId}`}
              onToggle={(d) => enqueue({ kind: "toggle", stepId: s.id, done: d })} onMove={(dir) => enqueue({ kind: "move", stepId: s.id, dir })}
              onDragStart={() => { dragFrom.current = i; }}
              onDragOver={() => { if (dragFrom.current !== null && over !== i) setOver(i); }}
              onDragEnd={() => { dragFrom.current = null; setOver(null); }}
              onDrop={() => { const f = dragFrom.current !== null ? p.steps[dragFrom.current] : null; if (f && f.id !== s.id) enqueue({ kind: "moveTo", stepId: f.id, targetId: s.id }); dragFrom.current = null; setOver(null); }}
            />
          ))}
        </ol>
        <p role="status" aria-live="polite" className="sr-only">{announce}</p>
        <Button variant="outline" onClick={() => setRebuildOpen(true)}>Rebuild plan</Button>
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
        {mutationError != null && (
          <div className="space-y-2">
            <ErrorState error={mutationError} onRetry={() => void retry()} />
            <p role="status" className="text-center text-sm text-ink">Couldn&apos;t save. {waiting} change{waiting === 1 ? "" : "s"} waiting.</p>
          </div>
        )}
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
