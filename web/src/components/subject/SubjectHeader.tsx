import Link from "next/link";
import type { Subject, SubjectFile } from "@/lib/api/types";
import { EditSubjectDialog } from "./EditSubjectDialog";

export function FileChips({ subjectId, files, subject }: { subjectId: string; files: SubjectFile[]; subject?: Subject }) {
  const decks = files.filter((f) => f.role === "material" && f.kind === "pptx").length;
  const notes = files.filter((f) => f.role === "material" && f.kind !== "pptx").length;
  const papers = files.filter((f) => f.role === "past_paper").length;
  const syllabus = files.some((f) => f.role === "syllabus");
  const chips = [
    decks > 0 && `${decks} lecture ${decks === 1 ? "deck" : "decks"}`,
    notes > 0 && `${notes} ${notes === 1 ? "PDF" : "PDFs"} of notes`,
    papers > 0 && `${papers} past ${papers === 1 ? "paper" : "papers"}`,
    syllabus && "Syllabus added",
  ].filter(Boolean) as string[];
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {chips.map((c) => <li key={c} className="rounded-full bg-chip px-3 py-1 text-sm text-ink">{c}</li>)}
      <li><Link href={`/app/subjects/${subjectId}/files`} className="text-sm font-semibold text-accent underline-offset-4 hover:underline">Add files</Link></li>
      {subject && <li><EditSubjectDialog subject={subject} /></li>}
    </ul>
  );
}

export function SubjectHeader({ subjectId, subject, count, files, hasUnits, view, onView }: {
  subjectId: string; subject?: Subject; count: number; files: SubjectFile[]; hasUnits: boolean;
  view: "priority" | "unit"; onView: (v: "priority" | "unit") => void;
}) {
  const tab = (v: "priority" | "unit", label: string) => (
    <button
      type="button" aria-pressed={view === v} onClick={() => onView(v)}
      className={`rounded-full px-4 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-accent ${view === v ? "bg-accent text-on-accent" : "bg-chip text-ink"}`}
    >{label}</button>
  );
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">Start with what&apos;s <em className="text-accent">most likely</em> to come.</h1>
      <p className="text-ink">{count} {count === 1 ? "topic" : "topics"} found across your files, ranked by exam priority.</p>
      <FileChips subjectId={subjectId} files={files} subject={subject} />
      {hasUnits && <div role="group" aria-label="View" className="flex gap-2">{tab("priority", "By priority")}{tab("unit", "By unit")}</div>}
    </div>
  );
}
