import { Check } from "lucide-react";
import { BLOOM_NAMES, type BloomLevel } from "@/lib/learning/rules";
import { cn } from "@/lib/utils";

export function BloomLadder({ level, complete }: { level: BloomLevel; complete: boolean }) {
  return (
    <ol aria-label="Bloom levels" className="flex flex-wrap gap-1.5">
      {([1, 2, 3, 4, 5, 6] as BloomLevel[]).map((l) => {
        const done = complete || l < level;
        const current = !complete && l === level;
        return (
          <li
            key={l}
            aria-current={current ? "step" : undefined}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium",
              current ? "border-accent bg-accent text-on-accent" : done ? "border-line bg-card text-ink" : "border-line bg-card text-muted",
            )}
          >
            {done && <Check className="size-3" aria-hidden />}
            {BLOOM_NAMES[l]}
            <span className="sr-only">{done ? " (done)" : current ? " (current)" : " (upcoming)"}</span>
          </li>
        );
      })}
    </ol>
  );
}
