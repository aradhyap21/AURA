"use client";

import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BloomBar } from "@/components/learning/BloomBar";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api/client";
import { useStartQuiz, useStartWritten } from "@/lib/api/hooks";
import type { TopicDetail } from "@/lib/api/types";
import { BLOOM_NAMES } from "@/lib/learning/rules";

export function LevelCard({ topic, subjectId }: { topic: TopicDetail; subjectId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const start = useStartQuiz();
  const written = useStartWritten();
  const active = useQuery({ queryKey: ["activeQuiz", topic.id], queryFn: () => api.activeQuiz(topic.id) });
  const p = topic.progress;
  const base = `/app/subjects/${subjectId}/topics/${topic.id}`;
  const busy = start.isPending || written.isPending;
  const fail = (e: unknown, fallback: string) => toast.error(e instanceof ApiError ? e.message : fallback);

  async function go(mode: "quiz" | "placement") {
    try {
      const s = await start.mutateAsync({ topicId: topic.id, mode });
      await qc.invalidateQueries({ queryKey: ["activeQuiz", topic.id] });
      router.push(`${base}/quiz/${s.id}`);
    } catch (e) { fail(e, "Couldn't start the quiz. Try again."); }
  }
  async function goWritten() {
    try {
      const w = await written.mutateAsync(topic.id);
      router.push(`${base}/written/${w.id}`);
    } catch (e) { fail(e, "Couldn't start the written question. Try again."); }
  }

  const session = active.data ?? null;
  let label: string;
  let onClick: () => void;
  if (session) {
    label = `Resume quiz (${session.index + 1}/${session.total})`;
    onClick = () => router.push(`${base}/quiz/${session.id}`);
  } else if (p.level >= 5 && !p.complete && p.answered > 0) {
    label = `Write an answer: ${BLOOM_NAMES[p.level]}`;
    onClick = () => void goWritten();
  } else {
    label = p.answered === 0 ? "Start quiz" : `Quiz me: continue at ${BLOOM_NAMES[p.level]}`;
    onClick = () => void go("quiz");
  }

  return (
    <section aria-label="Your level" className="space-y-4 rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-xl font-bold text-ink">Your level</h2>
      <BloomBar progress={p} status={topic.status} />
      {p.unresolvedMisconception && <p className="rounded-xl bg-bad-bg p-3 text-sm text-ink"><span aria-hidden className="mr-2 inline-block size-2 rounded-full bg-bad" />One misconception to fix.</p>}
      <div className="flex flex-col gap-2">
        <Button onClick={onClick} disabled={busy}>{label}</Button>
        {p.answered === 0 && !session && <Button variant="outline" onClick={() => void go("placement")} disabled={busy}>Placement test</Button>}
      </div>
    </section>
  );
}
