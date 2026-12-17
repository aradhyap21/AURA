"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { PlanStep } from "@/lib/api/types";
import { formatMinutes } from "@/lib/format";

export interface PlanStepRowProps {
  step: PlanStep; href: string; first: boolean; last: boolean; locked?: boolean; over?: boolean;
  onToggle: (done: boolean) => void; onMove: (dir: -1 | 1) => void;
  onDragStart: () => void; onDragOver: () => void; onDragEnd: () => void; onDrop: () => void;
}

export function PlanStepRow({ step, href, first, last, locked, over, onToggle, onMove, onDragStart, onDragOver, onDragEnd, onDrop }: PlanStepRowProps) {
  const text = `${step.title}: ${step.label}`;
  const btn = "rounded-md border border-line p-1 text-ink hover:bg-chip aria-disabled:opacity-40";
  return (
    <li
      data-testid="plan-step" data-step-id={step.id} draggable={!locked}
      onDragStart={onDragStart} onDragOver={(e) => { e.preventDefault(); onDragOver(); }} onDragEnd={onDragEnd}
      onDrop={(e) => { e.preventDefault(); onDrop(); }}
      className={`flex items-center gap-3 rounded-xl border bg-card p-3 ${over ? "border-accent ring-2 ring-accent" : "border-line"}`}
    >
      <GripVertical className="size-4 shrink-0 text-muted" aria-hidden />
      <input
        type="checkbox" className="size-4 accent-accent" checked={step.done} aria-disabled={locked || undefined}
        aria-label={`Mark done: ${text}`} onChange={(e) => { if (!locked) onToggle(e.target.checked); }}
      />
      <span data-testid="plan-step-minutes" data-minutes={step.minutes} className="w-20 shrink-0 text-sm font-medium text-ink">{formatMinutes(step.minutes)}</span>
      <Link href={href} className={`min-w-0 flex-1 text-ink underline-offset-4 hover:underline ${step.done ? "line-through" : ""}`}>{text}</Link>
      <span className="flex gap-1">
        <button type="button" data-move="up" aria-label={`Move up: ${text}`} aria-disabled={locked || first || undefined} onClick={() => { if (!locked && !first) onMove(-1); }} className={btn}>
          <ArrowUp className="size-4" aria-hidden />
        </button>
        <button type="button" data-move="down" aria-label={`Move down: ${text}`} aria-disabled={locked || last || undefined} onClick={() => { if (!locked && !last) onMove(1); }} className={btn}>
          <ArrowDown className="size-4" aria-hidden />
        </button>
      </span>
    </li>
  );
}
