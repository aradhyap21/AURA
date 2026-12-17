import type { TopicsResponse, TopicSummary } from "@/lib/api/types";
import type { Priority } from "@/lib/learning/plan";
import { TopicRow } from "./TopicRow";

const PRIORITY_LABEL: Record<Priority, string> = { high: "High priority", medium: "Medium priority", low: "Low priority" };

function Group({ title, topics, missing = [] }: { title: string; topics: TopicSummary[]; missing?: string[] }) {
  if (topics.length === 0 && missing.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      <ul className="space-y-3">
        {topics.map((t) => <TopicRow key={t.id} topic={t} />)}
        {missing.map((m) => (
          <li key={m} className="rounded-2xl border border-dashed border-line bg-card px-4 py-3 text-sm text-ink">{`${m} — No material found`}</li>
        ))}
      </ul>
    </section>
  );
}

export function TopicList({ data, view }: { data: TopicsResponse; view: "priority" | "unit" }) {
  if (view === "priority") {
    return (
      <div className="space-y-8">
        {(["high", "medium", "low"] as Priority[]).map((p) => {
          const items = data.topics.filter((t) => t.priority === p);
          return <Group key={p} title={`${PRIORITY_LABEL[p]} · ${items.length}`} topics={items} />;
        })}
      </div>
    );
  }
  const units = [...data.units].sort((a, b) => a.order - b.order);
  const unitIds = new Set(units.map((u) => u.id));
  const loose = data.topics.filter((t) => !t.unitId || !unitIds.has(t.unitId));
  return (
    <div className="space-y-8">
      {units.map((u) => (
        <Group key={u.id} title={u.name} topics={data.topics.filter((t) => t.unitId === u.id)}
          missing={data.missingSyllabusTopics.filter((m) => m.unitId === u.id).map((m) => m.title)} />
      ))}
      <Group title="Other topics" topics={loose} />
    </div>
  );
}
