"use client";

import { EmptyState } from "@/components/common/EmptyState";
import type { TopicDetail } from "@/lib/api/types";
import { SourceChip } from "./SourceChip";

export function DefinitionsTab({ topic, selectedId, onSelect }: { topic: TopicDetail; selectedId: string | null; onSelect: (id: string) => void }) {
  if (!topic.definitions.length) return <EmptyState title="No definitions yet" body="Definitions appear here when your files define terms for this topic." />;
  return (
    <dl className="space-y-3">
      {topic.definitions.map((d) => (
        <div key={d.term} className="rounded-xl border border-line bg-card p-4">
          <dt className="font-semibold text-ink">{d.term}</dt>
          <dd className="mt-1 flex flex-wrap items-start gap-2 text-ink">
            <span className="min-w-0 flex-1">{d.text}</span>
            {d.source && <SourceChip label={d.source.label} active={d.source.sourceId === selectedId} onClick={() => onSelect(d.source!.sourceId)} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
