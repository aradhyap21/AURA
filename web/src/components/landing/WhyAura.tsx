const ROWS = [
  ["Works for any college and syllabus", "Built from your files", "Only the colleges they've collected", false],
  ["Tells you what to study first", "Ranked automatically, from your past papers", "Hand-picked, often paid, for a few subjects", null],
  ["Tests whether you know it", "Adaptive quizzes on Bloom's levels", "Download and read", false],
  ["Reads diagrams and scanned pages", "OCR + diagram reading", "Not available", false],
  ["Plans your remaining hours", "\"3 hours tonight\" plan", "Not available", false],
] as const;

export function WhyAura() {
  return (
    <section id="why" className="border-t border-line py-16 lg:py-20">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Why AURA</div>
        <h2 className="font-display mb-3.5 mt-3 max-w-[760px] text-4xl font-bold leading-[1.05] tracking-tight text-ink lg:text-[46px]">
          Made from <em className="font-semibold italic text-accent">your</em> material, not someone else&apos;s.
        </h2>
        <p className="max-w-[640px] text-[17px] leading-relaxed text-muted">
          Notes collections only cover some colleges and some subjects. AURA works on whatever your professor actually taught.
        </p>
        <div className="mt-10 overflow-x-auto rounded-[18px] border border-line bg-card">
          <table className="w-full min-w-[560px] border-collapse text-[15px]">
            <thead>
              <tr>
                <th scope="col" className="bg-bg px-5 py-4 text-left"><span className="sr-only">Feature</span></th>
                <th scope="col" className="bg-bg px-5 py-4 text-left text-[13px] font-semibold text-accent">AURA</th>
                <th scope="col" className="bg-bg px-5 py-4 text-left text-[13px] font-semibold text-muted">Typical notes &amp; PYQ sites</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([f, us, them, no]) => (
                <tr key={f}>
                  <th scope="row" className="border-t border-line px-5 py-4 text-left font-normal text-ink">{f}</th>
                  <td className="border-t border-line px-5 py-4 font-semibold text-ink">
                    <span aria-hidden="true" className="text-accent">✓</span> {us}
                  </td>
                  <td className="border-t border-line px-5 py-4 text-muted">
                    {no === false && <span aria-hidden="true" className="text-bad">✕ </span>}
                    {them}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
