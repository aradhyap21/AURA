import Link from "next/link";
import { X } from "lucide-react";

export function QuizBar({ href, title, subject, placement, index, total }: {
  href: string; title: string; subject: string; placement: boolean; index: number; total: number;
}) {
  const shown = Math.min(index + 1, total);
  const pct = Math.round((Math.min(index, total) / total) * 100);
  return (
    <header className="flex items-center gap-3 border-b border-line bg-card px-4 py-3 sm:px-6">
      <Link href={href} aria-label="Leave quiz. Progress is saved" className="rounded-md p-1 text-ink focus-visible:outline-2 focus-visible:outline-accent">
        <X className="size-5" aria-hidden />
      </Link>
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
        {placement ? "Placement test · " : ""}{title} · {subject}
      </p>
      <div role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(index, total)} className="hidden h-2 w-40 overflow-hidden rounded-full bg-chip sm:block">
        <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-sm font-medium tabular-nums text-ink">{shown} / {total}</p>
    </header>
  );
}
