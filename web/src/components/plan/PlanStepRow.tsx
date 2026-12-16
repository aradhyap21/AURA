"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import type { PlanStep } from "@/lib/api/types";
import { formatMinutes } from "@/lib/format";

export interface PlanStepRowProps {
  step: PlanStep; href: string; first: boolean; last: boolean; disabled?: boolean;
  onToggle: (done: boolean) => void; onMove: (dir: -1 | 1) => void;
  onDragStart: () => void; onDrop: () => void;
}

export function PlanStepRow({ step, href, first, last, disabled, onToggle, onMove, onDragStart, onDrop }: PlanStepRowProps) {
  const text = `${step.title}: ${step.label}`;
  return (
    <li
      data-testid="plan-step" draggable={!disabled}
      onDragStart={onDragStart} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onDrop(); }}
      className="flex items-center gap-3 rounded-xl border border-line bg-card p-3"
    >
      <GripVertical className="size-4 shrink-0 text-muted" aria-hidden />
      <input
        type="checkbox" className="size-4 accent-accent" checked={step.done} disabled={disabled}
        aria-label={`Mark done: ${text}`} onChange={(e) => onToggle(e.target.checked)}
      />
      <span className="w-20 shrink-0 text-sm font-medium text-ink">{formatMinutes(step.minutes)}</span>
      <Link href={href} className={`min-w-0 flex-1 text-ink underline-offset-4 hover:underline ${step.done ? "line-through" : ""}`}>{text}</Link>
      <span className="flex gap-1">
        <button type="button" aria-label={`Move up: ${text}`} disabled={disabled || first} onClick={() => onMove(-1)} className="rounded-md border border-line p-1 text-ink hover:bg-chip disabled:opacity-40">
          <ArrowUp className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label={`Move down: ${text}`} disabled={disabled || last} onClick={() => onMove(1)} className="rounded-md border border-line p-1 text-ink hover:bg-chip disabled:opacity-40">
          <ArrowDown className="size-4" aria-hidden />
        </button>
      </span>
    </li>
  );
}
