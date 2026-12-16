import { BloomLadder } from "@/components/learning/BloomLadder";
import { ConfidenceScale } from "@/components/learning/ConfidenceScale";
import { OptionButton, type OptionState } from "./OptionButton";
import type { QuizQuestion } from "@/lib/api/types";
import type { Confidence } from "@/lib/learning/rules";

export const LETTERS = ["A", "B", "C", "D"] as const;

export function QuestionCard({ question, selected, confidence, onSelect, onConfidence, disabled, states, tags, children }: {
  question: QuizQuestion; selected: number | null; confidence: Confidence | null;
  onSelect?: (i: number) => void; onConfidence?: (c: Confidence) => void; disabled?: boolean;
  states?: OptionState[]; tags?: (string | undefined)[]; children?: React.ReactNode;
}) {
  const review = !!states;
  return (
    <div className="space-y-5">
      <BloomLadder level={question.level} complete={false} />
      <h1 id="quiz-question" tabIndex={-1} className="font-display text-2xl leading-snug text-ink outline-none focus-visible:outline-2 focus-visible:outline-accent sm:text-3xl">{question.text}</h1>
      <div data-quiz-keys role="radiogroup" aria-label="Answer options" className="space-y-2.5">
        {question.options.map((o, i) => (
          <OptionButton
            key={i} letter={LETTERS[i]} text={o} disabled={disabled || review}
            state={states?.[i] ?? (selected === i ? "selected" : "idle")} tag={tags?.[i]} checked={selected === i} onClick={() => onSelect?.(i)}
          />
        ))}
      </div>
      {!review && (
        <div className="space-y-2">
          <p className="text-sm text-ink"><span className="font-semibold">How sure are you?</span> · Be honest. A confident wrong answer tells us the most.</p>
          <ConfidenceScale value={confidence} onChange={(c) => onConfidence?.(c)} disabled={disabled} />
        </div>
      )}
      {children}
    </div>
  );
}
