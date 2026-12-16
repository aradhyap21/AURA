"use client";

import { useRef } from "react";
import { CONFIDENCE_LABELS, type Confidence } from "@/lib/learning/rules";
import { cn } from "@/lib/utils";

const VALUES: Confidence[] = [1, 2, 3, 4, 5];

export function ConfidenceScale({ value, onChange, disabled }: { value: Confidence | null; onChange: (c: Confidence) => void; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, delta: number) => {
    const next = ((from + delta + 5) % 5);
    onChange(VALUES[next]);
    refs.current[next]?.focus();
  };
  return (
    <div data-quiz-keys role="radiogroup" aria-label="How confident are you?" className="flex flex-wrap gap-2">
      {VALUES.map((v, i) => {
        const checked = value === v;
        return (
          <button
            key={v}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled}
            tabIndex={checked || (value === null && i === 0) ? 0 : -1}
            onClick={() => onChange(v)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(i, 1); }
              else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(i, -1); }
            }}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50",
              checked ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink hover:bg-chip",
            )}
          >
            {CONFIDENCE_LABELS[v]}
          </button>
        );
      })}
    </div>
  );
}
