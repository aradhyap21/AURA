import { cn } from "@/lib/utils";

export function SourceChip({ label, active, onClick }: { label: string; active?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        active ? "border-accent bg-chip" : "border-line bg-card hover:bg-chip",
      )}
    >
      {active && <span aria-hidden className="mr-1.5 inline-block size-1.5 rounded-full bg-accent" />}
      {label}
    </button>
  );
}
