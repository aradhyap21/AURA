import type { TopicStatus } from "@/lib/learning/rules";
import { cn } from "@/lib/utils";

const MAP: Record<TopicStatus, { text: string; bg: string; dot: string }> = {
  weak: { text: "Weak", bg: "bg-bad-bg", dot: "bg-bad" },
  in_progress: { text: "In progress", bg: "bg-hot-bg", dot: "bg-hot" },
  strong: { text: "Strong", bg: "bg-chip", dot: "bg-accent" },
  not_tested: { text: "Not tested", bg: "bg-chip", dot: "bg-muted" },
};

const Pill = ({ bg, dot, children }: { bg: string; dot: string; children: React.ReactNode }) => (
  <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-ink", bg)}>
    <span aria-hidden className={cn("size-2 rounded-full", dot)} />
    {children}
  </span>
);

export function StatusBadge({ status, misconception }: { status: TopicStatus; misconception?: boolean }) {
  const s = MAP[status];
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Pill bg={s.bg} dot={s.dot}>{s.text}</Pill>
      {misconception && <Pill bg="bg-bad-bg" dot="bg-bad">Misconception</Pill>}
    </span>
  );
}
