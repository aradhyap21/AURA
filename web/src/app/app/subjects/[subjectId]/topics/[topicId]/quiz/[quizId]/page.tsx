"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ErrorState } from "@/components/common/ErrorState";
import { Feedback } from "@/components/quiz/Feedback";
import { LETTERS, QuestionCard } from "@/components/quiz/QuestionCard";
import { QuizBar } from "@/components/quiz/QuizBar";
import { QuizSummary } from "@/components/quiz/QuizSummary";
import type { OptionState } from "@/components/quiz/OptionButton";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
import { useAnswer, useQuiz, useStartWritten, useSubject, useTopic } from "@/lib/api/hooks";
import type { AnswerResult, QuizQuestion } from "@/lib/api/types";
import { BLOOM_NAMES, CONFIDENCE_LABELS, type Confidence } from "@/lib/learning/rules";

type Reviewed = { result: AnswerResult; question: QuizQuestion; picked: number };

export default function QuizPage({ params }: { params: Promise<{ subjectId: string; topicId: string; quizId: string }> }) {
  const { subjectId, topicId, quizId } = use(params);
  const router = useRouter();
  const quiz = useQuiz(quizId);
  const topic = useTopic(topicId);
  const subject = useSubject(subjectId);
  const answer = useAnswer();
  const startWritten = useStartWritten();
  const [picked, setPicked] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const shownAt = useRef(0);
  const dialogOpen = useRef(false);
  const onDialogChange = useCallback((o: boolean) => { dialogOpen.current = o; }, []);

  const session = quiz.data;
  const current = session?.current ?? null;
  const topicHref = `/app/subjects/${subjectId}/topics/${topicId}`;

  const submit = useCallback(async () => {
    if (busy.current || reviewed || !current || picked === null || confidence === null) return;
    busy.current = true;
    setError(null);
    try {
      const result = await answer.mutateAsync({
        quizId, topicId, subjectId, questionId: current.id, optionIndex: picked, confidence,
      });
      shownAt.current = Date.now();
      setReviewed({ result, question: current, picked });
      if (result.levelChanged === "up") toast.success(`Up to ${BLOOM_NAMES[result.progress.level]}!`);
    } catch (e) {
      setError(e);
      busy.current = false;
    }
  }, [answer, confidence, current, picked, quizId, reviewed, subjectId, topicId]);

  const next = useCallback(() => {
    busy.current = false;
    setReviewed(null);
    setPicked(null);
    setConfidence(null);
    document.getElementById("quiz-question")?.focus();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.shiftKey && e.key === "Enter") return;
      if (dialogOpen.current) return;
      const t = e.target as HTMLElement | null;
      const inQuizKeys = !!t?.closest?.("[data-quiz-keys]") && e.key !== "Enter";
      if (!inQuizKeys && t?.closest?.('a, button, [role="dialog"], input, textarea, select, [contenteditable]')) return;
      if (inQuizKeys && t?.closest?.('[role="dialog"], input, textarea, select, [contenteditable]')) return;
      if (e.key === "Enter") {
        if (reviewed) {
          e.preventDefault();
          if (Date.now() - shownAt.current > 400) next(); // a double Enter must not skip the feedback
        } else if (current && picked !== null && confidence !== null) {
          e.preventDefault();
          void submit();
        }
        return;
      }
      if (reviewed || answer.isPending || !current) return;
      // Letters follow the character typed, so the key labelled "A" picks A on any layout (AZERTY, Dvorak…).
      // Only when the browser reports no printable character do we fall back to the physical key.
      // Digits follow the physical key: Shift+4 reports "$" and AZERTY's unshifted top row reports "'" etc.
      const code = e.code ?? "";
      const key = e.key ?? "";
      const printable = key.length === 1;
      const letterM = /^Key([A-D])$/.exec(code);
      const digitM = /^(?:Digit|Numpad)([1-5])$/.exec(code);
      const letter = printable ? key.toUpperCase() : letterM ? letterM[1] : null;
      const digit = digitM ? digitM[1] : code ? null : key;
      const li = letter ? LETTERS.findIndex((l) => l === letter) : -1;
      if (li >= 0 && li < current.options.length) { setPicked(li); return; }
      if (digit && /^[1-5]$/.test(digit)) setConfidence(Number(digit) as Confidence);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer.isPending, confidence, current, next, picked, reviewed, submit]);

  async function written() {
    try {
      const w = await startWritten.mutateAsync(topicId);
      router.push(`${topicHref}/written/${w.id}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't start the written question. Try again.");
    }
  }

  if (quiz.error) return <main className="mx-auto max-w-3xl px-4 py-10"><ErrorState error={quiz.error} onRetry={() => void quiz.refetch()} /></main>;
  if (!session) return <main className="mx-auto max-w-3xl px-4 py-10"><div role="status" aria-label="Loading quiz" className="h-48 animate-pulse rounded-2xl bg-chip" /></main>;

  const bar = (
    <QuizBar
      href={topicHref} title={topic.data?.title ?? "Topic"} subject={subject.data?.name ?? "Subject"}
      placement={session.mode === "placement"} index={reviewed ? reviewed.result.session.index - 1 : session.index} total={session.total}
    />
  );

  let body: React.ReactNode;
  if (reviewed) {
    const { result, question, picked: p } = reviewed;
    const states: OptionState[] = question.options.map((_, i) =>
      i === result.correctIndex ? "correct" : i === p ? "wrong" : "dim");
    const tags = question.options.map((_, i) =>
      i === result.correctIndex ? (p === i ? `Correct · Your answer · ${CONFIDENCE_LABELS[result.record.confidence]}` : "Correct") : i === p ? `Your answer · ${CONFIDENCE_LABELS[result.record.confidence]}` : undefined);
    body = (
      <QuestionCard question={question} selected={p} confidence={null} states={states} tags={tags}>
        <Feedback result={result} level={question.level} onNext={next} last={result.session.finished} onDialogChange={onDialogChange} />
      </QuestionCard>
    );
  } else if (session.finished) {
    body = (
      <QuizSummary
        session={session} topicHref={topicHref} reviseHref={`/app/subjects/${subjectId}/revise`}
        onWritten={() => void written()} writtenPending={startWritten.isPending}
      />
    );
  } else if (current) {
    const ready = picked !== null && confidence !== null;
    body = (
      <QuestionCard question={current} selected={picked} confidence={confidence} onSelect={setPicked} onConfidence={setConfidence} disabled={answer.isPending}>
        {error !== null && <ErrorState error={error} onRetry={() => void submit()} />}
        <Button onClick={() => void submit()} disabled={!ready || answer.isPending}>Check answer</Button>
      </QuestionCard>
    );
  } else {
    body = <ErrorState error={null} onRetry={() => void quiz.refetch()} />;
  }

  return (
    <div className="min-h-screen bg-bg">
      {bar}
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">{body}</main>
    </div>
  );
}
