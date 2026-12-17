import Link from "next/link";
import type { Subject } from "@/lib/api/types";
import { examCountdown } from "@/lib/format";

export function SubjectCard({ subject, now }: { subject: Subject; now: Date }) {
  const { counts, files } = subject;
  const countdown = examCountdown(subject.examDate, now);
  const filesLine = `${files.total} ${files.total === 1 ? "file" : "files"}${files.processing ? ` · ${files.processing} processing` : ""}${files.failed ? ` · ${files.failed} failed` : ""}`;
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-ink">
          <Link href={`/app/subjects/${subject.id}`} className="underline-offset-4 hover:underline">{subject.name}</Link>
        </h2>
        {countdown && <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-hot-bg px-2.5 py-0.5 text-xs font-semibold text-ink"><span aria-hidden className="size-2 rounded-full bg-hot" />{countdown}</span>}
      </div>
      <p className="flex flex-wrap gap-x-3 text-sm text-ink">
        <span>{counts.strong} strong</span>
        <span>{counts.weak} weak</span>
        <span>{counts.notTested} not tested</span>
      </p>
      <p className="text-sm text-ink/80">{filesLine}</p>
      {subject.nextAction && (
        <Link href={`/app/subjects/${subject.id}`} className="mt-auto text-sm font-semibold text-accent underline-offset-4 hover:underline">
          {subject.nextAction} →
        </Link>
      )}
    </article>
  );
}
