"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BloomLadder } from "@/components/learning/BloomLadder";
import { ErrorState } from "@/components/common/ErrorState";
import { WrittenResult } from "@/components/quiz/WrittenResult";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api/client";
import { useStartWritten, useSubmitWritten, useWritten } from "@/lib/api/hooks";
import type { WrittenResult as Result } from "@/lib/api/types";

const draftKey = (id: string) => `aura-written-draft-${id}`;
const readDraft = (id: string) => { try { return window.localStorage.getItem(draftKey(id)) ?? ""; } catch { return ""; } };
const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

export default function WrittenPage({ params }: { params: Promise<{ subjectId: string; topicId: string; writtenId: string }> }) {
  const { subjectId, topicId, writtenId } = use(params);
  const router = useRouter();
  const written = useWritten(writtenId);
  const submit = useSubmitWritten();
  const again = useStartWritten();
  const [text, setText] = useState(() => readDraft(writtenId));
  const [result, setResult] = useState<Result | null>(null);
  const busy = useRef(false);
  const topicHref = `/app/subjects/${subjectId}/topics/${topicId}`;

  useEffect(() => {
    try { window.localStorage.setItem(draftKey(writtenId), text); } catch { /* ignore */ }
  }, [text, writtenId]);

  if (written.error) return <main className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={written.error} onRetry={() => void written.refetch()} /></main>;
  const q = written.data;
  if (!q) return <main className="mx-auto max-w-3xl px-4 py-10"><div role="status" aria-label="Loading question" className="h-48 animate-pulse rounded-2xl bg-chip" /></main>;

  const done = result ?? q.result ?? null;
  const words = countWords(text);

  async function onSubmit() {
    if (busy.current || words < 1) return;
    busy.current = true;
    try {
      const r = await submit.mutateAsync({ writtenId, text, topicId, subjectId });
      setResult(r);
      try { window.localStorage.removeItem(draftKey(writtenId)); } catch { /* ignore */ }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't submit your answer. Your draft is saved. Try again.");
    } finally { busy.current = false; }
  }

  async function onNext() {
    try {
      const w = await again.mutateAsync(topicId);
      setResult(null);
      router.push(`${topicHref}/written/${w.id}`);
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't start the next question. Try again."); }
  }

  return (
    <div className="min-h-screen bg-bg">
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <p className="text-sm font-medium text-ink">Optional · about 5 min</p>
        <BloomLadder level={q.level} complete={false} />
        <h1 className="font-display text-2xl leading-snug text-ink sm:text-3xl">{q.prompt}</h1>
        <p className="text-sm text-ink">Hint: {q.hint}</p>
        {done ? (
          <WrittenResult result={done} topicHref={topicHref} onNext={() => void onNext()} />
        ) : (
          <>
            <Textarea
              aria-label="Your answer" aria-describedby="word-count" value={text} onChange={(e) => setText(e.target.value)} rows={9} disabled={submit.isPending}
              className="min-h-48 border-line bg-card text-ink"
            />
            <p id="word-count" className="text-sm text-ink">{words} {words === 1 ? "word" : "words"}</p>
            <div className="flex flex-wrap gap-3">
              <Button variant="outline" asChild><Link href={topicHref}>Skip for now</Link></Button>
              <Button onClick={() => void onSubmit()} disabled={words < 1 || submit.isPending}>
                {submit.isPending ? "Marking…" : "Submit for marking"}
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
