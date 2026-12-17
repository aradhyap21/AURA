"use client";

import { FileText, Image as ImageIcon, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFiles, useRetryFile } from "@/lib/api/hooks";
import type { FileStage, SubjectFile } from "@/lib/api/types";

const STAGE_LABEL: Record<FileStage, string> = {
  done: "✓ Done", ocr: "OCR", diagrams: "Diagrams", extracting: "Extracting", queued: "Queued", failed: "Failed",
};

const Icon = ({ kind }: { kind: SubjectFile["kind"] }) =>
  kind === "pptx" ? <Presentation className="size-5" aria-hidden /> : kind === "image" ? <ImageIcon className="size-5" aria-hidden /> : <FileText className="size-5" aria-hidden />;

const stageLabel = (f: SubjectFile) =>
  f.stage === "diagrams" && f.detail?.startsWith("Building topics") ? "Building topics" : STAGE_LABEL[f.stage];

export function ProcessingPanel({ subjectId }: { subjectId: string }) {
  const { data: files } = useFiles(subjectId);
  const retry = useRetryFile();
  const list = files ?? [];
  const running = list.some((f) => f.stage !== "done" && f.stage !== "failed");
  return (
    <section aria-label="Processing" className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-lg font-bold text-ink">{running ? "Reading your files…" : "All files read"}</h2>
      <p className="mt-1 text-sm text-ink">You can close this tab — processing keeps going.</p>
      {list.length === 0 && <p className="mt-4 text-sm text-ink">No files yet. Add some to get started.</p>}
      <ul className="mt-4 space-y-3">
        {list.map((f) => {
          const active = f.stage !== "done" && f.stage !== "failed";
          const pct = f.progress && f.progress.total > 0 ? Math.round((f.progress.done / f.progress.total) * 100) : 0;
          return (
            <li key={f.id} data-testid="file-row" className="space-y-1.5">
              <div className="flex items-center gap-3">
                <span className="text-ink"><Icon kind={f.kind} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{f.name}</p>
                  <p className="text-xs text-ink">{f.detail}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-ink ${f.stage === "failed" ? "bg-bad-bg" : "bg-chip"}`}>
                  {f.stage === "failed" && <span aria-hidden className="size-2 rounded-full bg-bad" />}
                  {stageLabel(f)}
                </span>
              </div>
              {active && f.stage !== "queued" && !f.progress && (
                <div role="progressbar" aria-label={`${f.name} working`} aria-valuetext="Working…" className="h-1.5 overflow-hidden rounded-full bg-chip">
                  <div className="h-full w-1/3 motion-safe:animate-pulse rounded-full bg-accent" />
                </div>
              )}
              {active && f.stage !== "queued" && f.progress && (
                <div role="progressbar" aria-label={`${f.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 overflow-hidden rounded-full bg-chip">
                  <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                </div>
              )}
              {f.stage === "failed" && (
                <div className="flex flex-wrap items-center gap-2 pl-8">
                  <p className="border-l-2 border-bad pl-2 text-sm text-ink">{f.error ?? "We couldn't read this file."}</p>
                  <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate({ fileId: f.id, subjectId })}>Retry</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-sm text-ink">Topics appear as soon as the first files finish.</p>
    </section>
  );
}
