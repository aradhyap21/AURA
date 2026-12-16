import Link from "next/link";
import type { Plan } from "@/lib/api/types";
import { formatMinutes } from "@/lib/format";

export function PlanCard({ subjectId, plan }: { subjectId: string; plan: Plan | null | undefined }) {
  const href = `/app/subjects/${subjectId}/plan`;
  return (
    <section aria-label="Tonight's plan" className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-lg font-bold text-ink">Tonight&apos;s plan</h2>
      {plan ? (
        <>
          <ol className="mt-3 space-y-2">
            {plan.steps.map((s) => (
              <li key={s.id} className={`flex gap-3 text-sm text-ink ${s.done ? "line-through" : ""}`}>
                <span className="w-16 shrink-0 font-medium">{formatMinutes(s.minutes)}</span>
                <span>{s.title} · {s.label}</span>
              </li>
            ))}
          </ol>
          <Link href={href} className="mt-4 inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">Continue plan →</Link>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink">Tell AURA how much time you have and get a step-by-step plan.</p>
          <Link href={href} className="mt-4 inline-block rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent/90">Plan tonight</Link>
        </>
      )}
    </section>
  );
}
