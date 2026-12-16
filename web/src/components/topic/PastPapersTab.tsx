import { EmptyState } from "@/components/common/EmptyState";
import type { PastPaperQuestion } from "@/lib/api/types";

export function PastPapersTab({ questions }: { questions: PastPaperQuestion[] }) {
  if (!questions.length) return <EmptyState title="No past-paper questions" body="Add past papers to see how this topic is asked." />;
  return (
    <ul className="space-y-3">
      {questions.map((q, i) => (
        <li key={i} className="rounded-xl border border-line bg-card p-4 text-ink">
          <p className="mb-1 text-xs font-semibold">{q.paper}{q.year ? ` · ${q.year}` : ""}{q.marks != null ? ` · ${q.marks} marks` : ""}</p>
          <p>{q.text}</p>
        </li>
      ))}
    </ul>
  );
}
