import type { TopicDetail, Unit } from "@/lib/api/types";

const PRIORITY = {
  high: { text: "High priority", dot: "bg-bad" },
  medium: { text: "Medium priority", dot: "bg-hot" },
  low: { text: "Low priority", dot: "bg-muted" },
} as const;

const Tag = ({ children, dot }: { children: React.ReactNode; dot?: string }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-chip px-2.5 py-0.5 text-xs font-semibold text-ink">
    {dot && <span aria-hidden className={`size-2 rounded-full ${dot}`} />}
    {children}
  </span>
);

export function TopicHeader({ topic, unit, paperCount }: { topic: TopicDetail; unit: Unit | null; paperCount: number }) {
  const p = PRIORITY[topic.priority];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Tag dot={p.dot}>{p.text}</Tag>
        {topic.pastPaperCount > 0 && <Tag>{topic.pastPaperCount} questions across your {paperCount} past papers</Tag>}
        {unit && <Tag>{unit.name}</Tag>}
        <Tag>In {topic.fileCount} of your files</Tag>
      </div>
      <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">{topic.title}</h1>
    </div>
  );
}
