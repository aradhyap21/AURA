import type { TopicStatus } from "@/lib/learning/rules";
import { cn } from "@/lib/utils";

const MAP: Record<TopicStatus, { text: string; cls: string }> = {
  weak: { text: "Weak", cls: "bg-bad-bg text-bad" },
  in_progress: { text: "In progress", cls: "bg-hot-bg text-hot" },
  strong: { text: "Strong", cls: "bg-accent text-on-accent" },
  not_tested: { text: "Not tested", cls: "bg-chip text-ink" },
};

export function StatusBadge({ status, misconception }: { status: TopicStatus; misconception?: boolean }) {
  const s = MAP[status];
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", s.cls)}>{s.text}</span>
      {misconception && <span className="rounded-full bg-bad-bg px-2.5 py-0.5 text-xs font-semibold text-bad">Misconception</span>}
    </span>
  );
}
