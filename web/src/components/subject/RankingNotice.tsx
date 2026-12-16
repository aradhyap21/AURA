"use client";

import { useState } from "react";
import type { TopicsResponse } from "@/lib/api/types";

interface Frozen { version: number; order: string[] }

/**
 * Keeps the displayed topic order stable. When a later fetch reports a higher rankingVersion,
 * the old order is kept (new topics hidden) until the student clicks Refresh.
 */
export function useStableRanking(data: TopicsResponse | undefined) {
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const ids = data?.topics.map((t) => t.id) ?? [];
  const adopt = !!data && (!frozen || frozen.order.length === 0 || data.rankingVersion <= frozen.version);
  if (data && adopt && (!frozen || frozen.version !== data.rankingVersion || frozen.order.join() !== ids.join())) {
    setFrozen({ version: data.rankingVersion, order: ids });
  }
  const stale = !!data && !!frozen && data.rankingVersion > frozen.version && frozen.order.length > 0;
  let view = data;
  if (data && stale && frozen) {
    const pos = new Map(frozen.order.map((id, i) => [id, i]));
    view = { ...data, topics: data.topics.filter((t) => pos.has(t.id)).sort((a, b) => pos.get(a.id)! - pos.get(b.id)!) };
  }
  return { view, stale, refresh: () => data && setFrozen({ version: data.rankingVersion, order: ids }) };
}

export function RankingNotice({ onRefresh }: { onRefresh: () => void }) {
  return (
    <div role="status" className="flex items-center justify-between gap-3 rounded-xl bg-chip px-4 py-2 text-sm text-ink">
      <span>Ranking updated</span>
      <button type="button" onClick={onRefresh} className="rounded-sm font-semibold text-ink underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Refresh</button>
    </div>
  );
}
