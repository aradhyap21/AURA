"use client";

import { useSource } from "@/lib/api/hooks";
import type { SourceRef } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { resolveApiUrl } from '@/lib/api/url';

export function SlideViewer({ sources, selectedId, onSelect }: { sources: SourceRef[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const id = selectedId ?? sources[0]?.sourceId ?? "";
  const source = useSource(id);
  const idx = sources.findIndex((s) => s.sourceId === id);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!sources.length) return;
    if (e.key === "ArrowRight") { e.preventDefault(); onSelect(sources[Math.min(sources.length - 1, idx + 1)].sourceId); }
    if (e.key === "ArrowLeft") { e.preventDefault(); onSelect(sources[Math.max(0, idx - 1)].sourceId); }
  }

  if (!sources.length) {
    return (
      <section aria-label="Slide viewer" className="rounded-2xl border border-line bg-card p-4 text-sm text-ink">
        No slides or pages are linked to this topic yet.
      </section>
    );
  }
  const s = source.data;
  return (
    <section
      aria-label="Slide viewer" tabIndex={0} onKeyDown={onKeyDown}
      className="space-y-3 rounded-2xl border border-line bg-card p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-ink">From your slides</p>
        <p className="truncate text-sm text-ink">{s ? `${s.fileName} · ${s.locator}` : "Loading…"}</p>
      </header>
      <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-chip">
        {/* eslint-disable-next-line @next/next/no-img-element -- mock SVGs served from /public */}
        {s && <img src={resolveApiUrl(s.imageUrl)} alt={`Slide: ${s.fileName} ${s.locator}`} className="size-full object-contain" />}
        {s?.caption && <p data-testid="slide-caption" className="absolute inset-x-0 bottom-0 bg-card/95 px-3 py-2 text-sm text-ink">{s.caption}</p>}
      </div>
      <div role="group" aria-label="Slides" className="flex flex-wrap gap-1.5">
        {sources.map((r) => (
          <button
            key={r.sourceId} type="button" onClick={() => onSelect(r.sourceId)} aria-pressed={r.sourceId === id}
            className={cn("rounded-md border px-2 py-1 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-accent", r.sourceId === id ? "border-accent bg-chip" : "border-line bg-card")}
          >
            {r.label}
          </button>
        ))}
      </div>
    </section>
  );
}
