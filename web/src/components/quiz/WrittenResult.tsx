import Link from "next/link";
import { CircleCheck, CircleDashed } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WrittenResult as Result } from "@/lib/api/types";
import { BLOOM_NAMES } from "@/lib/learning/rules";

export function WrittenResult({ result, topicHref, onNext }: { result: Result; topicHref: string; onNext: () => void }) {
  const pct = Math.round(result.score * 100);
  const next = result.passed && !result.progress.complete;
  return (
    <section aria-label="Marking result" className="space-y-4 rounded-2xl border border-line bg-card p-6 text-ink">
      <p className="flex items-center gap-2 text-lg font-semibold">
        {result.passed ? <CircleCheck className="size-5 text-accent" aria-hidden /> : <CircleDashed className="size-5 text-hot" aria-hidden />}
        {result.passed ? "Passed" : "Not yet"}
        <span className="font-display text-3xl">{pct}%</span>
      </p>
      <p>{result.feedback}</p>
      <p className="text-sm">Your level: {result.progress.complete ? "All six levels complete" : BLOOM_NAMES[result.progress.level]}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant={next ? "outline" : "default"}><Link href={topicHref}>Back to topic</Link></Button>
        {next && <Button onClick={onNext}>Try {BLOOM_NAMES[result.progress.level]}</Button>}
      </div>
    </section>
  );
}
