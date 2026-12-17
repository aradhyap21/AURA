"use client";

import type { TopicDetail } from "@/lib/api/types";
import { SourceChip } from "./SourceChip";

/** Allow-list sanitiser: keeps only <b> and <i> (no attributes); everything else becomes escaped text. */
export function sanitizeNote(html: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const out: string[] = [];
  let last = 0;
  for (const m of html.matchAll(/<(\/?)(b|i)\s*>/gi)) {
    out.push(esc(decodeEntities(stripTags(html.slice(last, m.index)))));
    out.push(`<${m[1]}${m[2].toLowerCase()}>`);
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(esc(decodeEntities(stripTags(html.slice(last)))));
  return out.join("");
}
const stripTags = (s: string) => s.replace(/<[^>]*>?/g, "");
const ENTITIES: Record<string, string> = { "&nbsp;": " ", "&apos;": "'", "&#39;": "'", "&quot;": '"', "&lt;": "<", "&gt;": ">", "&amp;": "&" };
const decodeEntities = (s: string) => s.replace(/&(nbsp|apos|#39|quot|lt|gt|amp);/g, (m) => ENTITIES[m]);

export const SafeHtml = ({ html, className }: { html: string; className?: string }) => (
  <span className={className} dangerouslySetInnerHTML={{ __html: sanitizeNote(html) }} />
);

export function NotesTab({ topic, selectedId, onSelect }: { topic: TopicDetail; selectedId: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="space-y-6">
      <section aria-labelledby="thirty">
        <h2 id="thirty" className="mb-3 font-display text-xl font-bold text-ink">The 30-second version</h2>
        <ul className="space-y-3">
          {topic.notes.map((n, i) => (
            <li key={i} className="flex flex-wrap items-start gap-2 text-ink">
              <SafeHtml html={n.html} className="min-w-0 flex-1" />
              {n.source && <SourceChip label={n.source.label} active={n.source.sourceId === selectedId} onClick={() => onSelect(n.source!.sourceId)} />}
            </li>
          ))}
        </ul>
      </section>
      {topic.definitions.length > 0 && (
        <section aria-labelledby="must">
          <h2 id="must" className="mb-3 font-display text-xl font-bold text-ink">Must-know definitions</h2>
          <dl className="space-y-3">
            {topic.definitions.slice(0, 2).map((d) => (
              <div key={d.term} className="rounded-xl border border-line bg-card p-3">
                <dt className="font-semibold text-ink">{d.term}</dt>
                <dd className="text-ink">{d.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {topic.howItsAsked && (
        <aside aria-label="How it's usually asked" className="rounded-2xl border border-hot bg-hot-bg p-4 text-ink">
          <h2 className="mb-1 font-semibold">How it&apos;s usually asked</h2>
          <p>{topic.howItsAsked}</p>
        </aside>
      )}
    </div>
  );
}
