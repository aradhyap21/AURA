import { BLOOM_NAMES, type BloomLevel, type TopicProgress, type TopicStatus } from "@/lib/learning/rules";
import { cn } from "@/lib/utils";

export function bloomLabel(p: Pick<TopicProgress, "level" | "answered" | "complete">): string {
  if (p.complete) return "Complete";
  if (p.answered === 0) return "Not tested yet";
  const next = p.level < 6 ? ` · next ${BLOOM_NAMES[(p.level + 1) as BloomLevel]}` : "";
  return `At ${BLOOM_NAMES[p.level]}${next}`;
}

export function BloomBar({ progress, status, size = "md" }: { progress: TopicProgress; status: TopicStatus; size?: "sm" | "md" }) {
  const filled = progress.complete ? 6 : progress.answered === 0 ? 0 : progress.level;
  const label = bloomLabel(progress);
  const on = status === "weak" ? "bg-bad" : "bg-accent";
  const [, atText, rest] = /^(At )(.*)$/.exec(label) ?? [];
  return (
    <div role="img" aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex gap-[3px]" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} data-testid="bloom-seg" data-on={i < filled} className={cn("flex-1 rounded-[3px]", size === "sm" ? "h-1.5" : "h-[7px]", i < filled ? on : "bg-chip")} />
        ))}
      </div>
      <small className="text-xs text-ink" aria-hidden>
        {atText ? <>{atText}<b className="font-semibold">{rest.split(" · ")[0]}</b>{rest.includes(" · ") ? ` · ${rest.split(" · ")[1]}` : ""}</> : <b className="font-semibold">{label}</b>}
      </small>
    </div>
  );
}
