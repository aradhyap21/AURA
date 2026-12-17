const ITEMS = [
  ["📄", "Any format", "PDF, PowerPoint, Word, text files and photos of handwritten notes."],
  ["🗂", "Past papers", "Optional. They push frequently asked topics to the top."],
  ["📋", "Syllabus", "Optional. Groups topics into your units and flags what's missing."],
  ["🔒", "Private", "Your files are only yours. Delete a subject or your account anytime."],
];

export function AnyCourse() {
  return (
    <section className="border-t border-line py-16 lg:py-20">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Any course</div>
        <h2 className="font-display mb-3.5 mt-3 max-w-[760px] text-4xl font-bold leading-[1.05] tracking-tight text-ink lg:text-[46px]">
          Engineering, medicine, law, commerce. <em className="font-semibold italic text-accent">If it&apos;s in your notes, it works.</em>
        </h2>
        <div className="mt-9 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {ITEMS.map(([icon, h, p]) => (
            <div key={h} className="rounded-2xl border border-line bg-card p-[18px]">
              <b className="mb-1 block text-[15px] text-ink"><span aria-hidden="true">{icon}</span> {h}</b>
              <span className="text-[13.5px] leading-snug text-muted">{p}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
