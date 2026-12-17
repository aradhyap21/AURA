const STEPS = [
  ["1", "Drop in everything", "Slides, notes, textbook chapters, scanned pages and photos. Add past papers and your syllabus if you have them."],
  ["2", "See what matters first", "Every topic is ranked by how often it shows up in your material and your past papers, so you know exactly where to start."],
  ["3", "Quiz until it sticks", "Questions climb Bloom's levels as you improve. Confident-but-wrong answers get caught and fixed before the exam does it for you."],
];

export function HowItWorks() {
  return (
    <section id="how" className="border-t border-line py-16 lg:py-20">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent">How it works</div>
        <h2 className="font-display mb-3.5 mt-3 max-w-[760px] text-4xl font-bold leading-[1.05] tracking-tight text-ink lg:text-[46px]">
          Three steps from a pile of PDFs to <em className="font-semibold italic text-accent">knowing it.</em>
        </h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map(([n, h, p]) => (
            <li key={n} className="rounded-[18px] border border-line bg-card p-6">
              <div className="font-display text-4xl font-bold leading-none text-accent">{n}</div>
              <h3 className="mb-2 mt-4 text-[19px] font-semibold text-ink">{h}</h3>
              <p className="text-[15px] leading-relaxed text-muted">{p}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
