"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BloomBar } from "@/components/learning/BloomBar";
import { Button } from "@/components/ui/button";
import { useStartQuiz } from "@/lib/api/hooks";
import type { TopicSummary } from "@/lib/api/types";

export function TopicRow({ topic }: { topic: TopicSummary }) {
  const router = useRouter();
  const start = useStartQuiz();
  const href = `/app/subjects/${topic.subjectId}/topics/${topic.id}`;
  const action = topic.status === "not_tested" ? "Start" : topic.status === "strong" ? "Review" : "Quiz me";

  const quizMe = async () => {
    const q = await start.mutateAsync({ topicId: topic.id, mode: "quiz" });
    router.push(`${href}/quiz/${q.id}`);
  };

  return (
    <li className="grid gap-3 rounded-2xl border border-line bg-card p-4 sm:grid-cols-[1fr_200px_auto] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold text-ink"><Link href={href} className="underline-offset-4 hover:underline">{topic.title}</Link></h3>
          {topic.progress.unresolvedMisconception && (
            <span className="rounded-full bg-bad-bg px-2.5 py-0.5 text-xs font-semibold text-bad">Misconception</span>
          )}
        </div>
        <p className="mt-0.5 text-sm text-ink">
          In {topic.fileCount} of your files{topic.pastPaperCount > 0 ? ` · asked in ${topic.pastPaperCount} past papers` : ""}
        </p>
      </div>
      <BloomBar progress={topic.progress} status={topic.status} size="sm" />
      {action === "Quiz me" ? (
        <Button variant="outline" disabled={start.isPending} onClick={() => void quizMe()}>{action}</Button>
      ) : (
        <Button asChild variant="outline"><Link href={href}>{action}</Link></Button>
      )}
    </li>
  );
}
