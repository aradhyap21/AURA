"use client";

import { useEffect, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { SlideViewer } from "@/components/topic/SlideViewer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSource } from "@/lib/api/hooks";
import type { AnswerResult } from "@/lib/api/types";
import { BLOOM_NAMES, CONFIDENCE_LABELS, type BloomLevel } from "@/lib/learning/rules";

export function Feedback({ result, level, onNext, last, onDialogChange }: { result: AnswerResult; level: BloomLevel; onNext: () => void; last: boolean; onDialogChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const src = useSource(result.source?.sourceId ?? "");
  const { record } = result;
  const heading = useRef<HTMLParagraphElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => () => onDialogChange?.(false), [onDialogChange]);
  const toggle = (o: boolean) => { setOpen(o); onDialogChange?.(o); };
  return (
    <div className="space-y-4" aria-live="polite">
      <p ref={heading} tabIndex={-1} className="font-semibold text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent">{record.correct ? "Correct" : "Not quite"}</p>
      {record.misconception && (
        <div role="note" className="rounded-xl border-2 border-bad bg-bad-bg p-3 text-ink">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-4 shrink-0 text-bad" aria-hidden />
            Misconception flagged: you were {CONFIDENCE_LABELS[record.confidence].toLowerCase()}, but this is a common mix-up
          </p>
          <p className="mt-1 text-sm">You&apos;ll get another {BLOOM_NAMES[level]} question on this before moving up.</p>
        </div>
      )}
      <p className="text-ink">{result.explanation}</p>
      {result.source && (
        <p className="text-sm text-ink">
          {src.data ? `From ${src.data.fileName}, ${src.data.locator}` : `From ${result.source.label}`} ·{" "}
          <button type="button" onClick={() => toggle(true)} className="font-semibold underline focus-visible:outline-2 focus-visible:outline-accent">Open slide</button>
        </p>
      )}
      {result.levelChanged === "down" && (
        <p role="status" className="rounded-xl border border-line bg-chip p-3 text-sm text-ink">
          Dropping back to {BLOOM_NAMES[result.progress.level]} to rebuild the basics.
        </p>
      )}
      <Button onClick={onNext}>{last ? "See results →" : "Next question →"}</Button>
      {result.source && (
        <Dialog open={open} onOpenChange={toggle}>
          <DialogContent>
            <DialogHeader><DialogTitle>Source slide</DialogTitle></DialogHeader>
            <SlideViewer sources={[result.source]} selectedId={result.source.sourceId} onSelect={() => {}} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
