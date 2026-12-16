import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { QuizSession } from "@/lib/api/types";
import { BLOOM_NAMES } from "@/lib/learning/rules";

export function QuizSummary({ session, topicHref, reviseHref, onWritten, writtenPending }: {
  session: QuizSession; topicHref: string; reviseHref: string; onWritten: () => void; writtenPending: boolean;
}) {
  const s = session.summary;
  if (!s) return null;
  const placement = session.mode === "placement";
  const right = session.answers.filter((a) => a.correct).length;
  return (
    <section aria-label="Results" className="space-y-5 rounded-2xl border border-line bg-card p-6 text-ink">
      <h1 className="font-display text-3xl">
        {placement ? `You start at ${BLOOM_NAMES[s.endLevel]}` : `You reached ${BLOOM_NAMES[s.endLevel]}`}
      </h1>
      {!placement && <p>{BLOOM_NAMES[s.startLevel]} → {BLOOM_NAMES[s.endLevel]}</p>}
      <p>{right} of {session.answers.length} answered correctly.</p>
      <p>{s.misconceptions === 0 ? "No misconceptions found." : `${s.misconceptions} misconception${s.misconceptions === 1 ? "" : "s"} found. Worth revising.`}</p>
      <div className="flex flex-wrap gap-3">
        {placement ? (
          <Button asChild><Link href={topicHref}>Start quiz at {BLOOM_NAMES[s.endLevel]}</Link></Button>
        ) : (
          <>
            <Button asChild><Link href={topicHref}>Back to topic</Link></Button>
            <Button asChild variant="outline"><Link href={reviseHref}>Revise weak topics</Link></Button>
            {s.writtenAvailable && (
              <Button variant="outline" onClick={onWritten} disabled={writtenPending}>Try a written question (Evaluate)</Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
