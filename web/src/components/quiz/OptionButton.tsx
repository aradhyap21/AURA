import { Check, CircleDot, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type OptionState = "idle" | "selected" | "correct" | "wrong" | "dim";

export function OptionButton({ letter, text, state, tag, disabled, checked, onClick }: {
  letter: string; text: string; state: OptionState; tag?: string; disabled?: boolean; checked?: boolean; onClick?: () => void;
}) {
  const selected = state === "selected";
  return (
    <button
      type="button" role="radio" aria-checked={checked ?? selected}
      disabled={disabled} onClick={onClick}
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border-2 p-3 text-left text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        state === "idle" && "border-line bg-card hover:bg-chip",
        selected && "border-accent bg-chip",
        state === "correct" && "border-accent bg-chip",
        state === "wrong" && "border-bad bg-bad-bg",
        state === "dim" && "border-line bg-card",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full border-2 text-sm font-semibold",
          state === "correct" ? "border-accent bg-accent text-on-accent" : state === "wrong" ? "border-bad bg-card text-bad" : selected ? "border-accent bg-card text-ink" : "border-line bg-card text-ink",
        )}
      >
        {state === "correct" ? <Check className="size-4" /> : state === "wrong" ? <X className="size-4" /> : letter}
      </span>
      <span className="flex-1">
        <span className="sr-only">{letter}. </span>{text}
        {selected && <span className="sr-only"> (Selected)</span>}
        {state === "correct" && <span className="sr-only"> (Correct answer)</span>}
        {tag && <span className="mt-1 block text-xs font-semibold text-ink">{tag}</span>}
      </span>
      {selected && <CircleDot aria-hidden className="mt-1 size-4 shrink-0 text-ink" />}
    </button>
  );
}
