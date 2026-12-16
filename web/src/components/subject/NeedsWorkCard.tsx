import Link from "next/link";
import type { TopicSummary } from "@/lib/api/types";
import { BLOOM_NAMES } from "@/lib/learning/rules";

export function NeedsWorkCard({ subjectId, topics }: { subjectId: string; topics: TopicSummary[] }) {
  const weak = topics.filter((t) => t.status === "weak");
  if (weak.length === 0) return null;
  return (
    <section aria-label="Needs work" className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-lg font-bold text-ink">Needs work</h2>
      <ul className="mt-3 space-y-2">
        {weak.map((t) => (
          <li key={t.id} className="flex items-baseline justify-between gap-2 text-sm text-ink">
            <Link href={`/app/subjects/${subjectId}/topics/${t.id}`} className="font-medium underline-offset-4 hover:underline">{t.title}</Link>
            <span className="text-bad">{t.progress.unresolvedMisconception ? "Misconception" : `Stuck at ${BLOOM_NAMES[t.progress.level]}`}</span>
          </li>
        ))}
      </ul>
      <Link href={`/app/subjects/${subjectId}/revise`} className="mt-4 inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">
        Revise weak topics ({weak.length})
      </Link>
    </section>
  );
}
