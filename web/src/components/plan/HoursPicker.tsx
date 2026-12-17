"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PRESETS = [1, 2, 3, 4, 6];

/** Hours left until local midnight, rounded down to 0.5 and clamped to 1–6. */
export function defaultHours(now: Date = new Date()): number {
  const left = (24 * 60 - (now.getHours() * 60 + now.getMinutes())) / 60;
  return Math.min(6, Math.max(1, Math.floor(left * 2) / 2));
}

export function HoursPicker({ onBuild, pending, label = "Build my plan", initialMinutes }: { onBuild: (minutes: number) => void; pending?: boolean; label?: string; initialMinutes?: number }) {
  const start = initialMinutes ? initialMinutes / 60 : defaultHours();
  const [hours, setHours] = useState<number>(start);
  const [custom, setCustom] = useState<string>(String(start));
  const inRange = hours >= 0.25 && hours <= 8;
  const quarter = Math.round(hours * 4) === hours * 4;
  const valid = inRange && quarter;
  return (
    <section aria-label="How much time do you have?" className="space-y-4 rounded-2xl border border-line bg-card p-6">
      <h2 className="font-display text-xl font-bold text-ink">How much time do you have tonight?</h2>
      <div role="group" aria-label="Hours" className="flex flex-wrap gap-2">
        {PRESETS.map((h) => (
          <button
            key={h} type="button" aria-pressed={hours === h}
            onClick={() => { setHours(h); setCustom(String(h)); }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${hours === h ? "border-accent bg-chip ring-2 ring-accent" : "border-line bg-card hover:bg-chip"}`}
          >
            {h} h
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-ink">
        Custom hours
        <Input
          type="number" min={0.25} max={8} step={0.25} className="w-24" value={custom}
          onChange={(e) => { setCustom(e.target.value); const n = Number(e.target.value); if (!Number.isNaN(n)) setHours(n); }}
        />
      </label>
      {!inRange && <p role="alert" className="text-sm text-ink">Choose between 0.25 and 8 hours.</p>}
      {inRange && !quarter && <p role="alert" className="text-sm text-ink">Use quarter-hour steps, e.g. 1.25</p>}
      <Button className="bg-accent text-on-accent hover:bg-accent/90" disabled={!valid} aria-disabled={pending || undefined} onClick={() => { if (!pending) onBuild(Math.round(hours * 60)); }}>{label}</Button>
    </section>
  );
}
