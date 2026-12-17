const LEVELS = [
  ["Remember", "Recall the definition", "done"],
  ["Understand", "Explain it in your words", "done"],
  ["Apply", "Solve the numerical. You're here", "now"],
  ["Analyze", "Compare and break it down", ""],
  ["Evaluate", "Judge and justify a choice", ""],
  ["Create", "Design something new", ""],
] as const;

const POINTS = [
  "Take a 2-minute placement test and skip what you already know",
  "Tap how sure you are, so lucky guesses don't count as knowing",
  "Write longer answers for Evaluate and Create, marked against your notes",
];

export function BloomStairs() {
  return (
    <section id="bloom" className="border-t border-line py-16 lg:py-20">
      <div className="mx-auto grid max-w-[1160px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Built on Bloom&apos;s taxonomy</div>
          <h2 className="font-display mb-3.5 mt-3 max-w-[760px] text-4xl font-bold leading-[1.05] tracking-tight text-ink lg:text-[46px]">
            Not just &ldquo;did you read it&rdquo;. <em className="font-semibold italic text-accent">Can you use it?</em>
          </h2>
          <p className="max-w-[640px] text-[17px] leading-relaxed text-muted">
            Most quiz apps only check if you remember. AURA moves you up the same six levels examiners write questions for.
          </p>
          <ul className="mt-5">
            {POINTS.map((p) => (
              <li key={p} className="relative border-t border-line py-2.5 pl-8 text-[15.5px] leading-normal text-ink">
                <span aria-hidden="true" className="absolute left-1 font-bold text-accent">✓</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <ol className="flex flex-col-reverse gap-1.5">
          {LEVELS.map(([name, desc, state], i) => (
            <li
              key={name}
              style={{ marginRight: `${(5 - i) * 20}px` }}
              className={`flex items-center gap-3.5 rounded-xl border px-4 py-3 text-[14.5px] ${
                state === "now" ? "border-transparent bg-accent text-on-accent" : state === "done" ? "border-accent bg-chip text-ink" : "border-line bg-card text-ink"
              }`}
            >
              <b className="w-[100px] shrink-0 font-semibold">{name}</b>
              <span className={`text-[13.5px] ${state === "now" ? "text-on-accent" : "text-ink"}`}>{desc}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
