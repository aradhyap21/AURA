import Link from "next/link";
import { START_HREF } from "./Cta";

const FORMATS = ["PDF", "PPT / PPTX", "DOC / DOCX", "TXT", "Scanned pages", "Photos of notes"];

function Ladder({ on, weak }: { on: number; weak?: boolean }) {
  return (
    <div className="flex gap-0.5" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <i
          key={i}
          className={`h-1.5 flex-1 rounded-sm ${i < on ? (weak ? "bg-bad" : "bg-accent") : "bg-chip"}`}
        />
      ))}
    </div>
  );
}

function Paper({ type, name, pos, dot, w }: { type: string; name: string; pos: string; dot: string; w: string }) {
  return (
    <div className={`absolute h-[104px] w-[150px] rounded-2xl border border-line bg-card p-3 text-[11.5px] font-semibold text-ink shadow-xl ${pos}`}>
      <span className="mb-1.5 inline-flex items-center gap-1.5 rounded bg-chip px-1.5 py-0.5 text-[10px] text-ink">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {type}
      </span>
      <br />
      {name}
      <i className="mt-2 block h-1.5 rounded-sm bg-chip" />
      <i className="mt-2 block h-1.5 rounded-sm bg-chip" style={{ width: w }} />
    </div>
  );
}

const ROWS = [
  { n: "01", t: "CPU Scheduling", why: "Asked in 3 of 4 past papers", on: 2, weak: true },
  { n: "02", t: "Deadlocks", why: "In 4 lectures + 3 past papers", on: 4, weak: false },
  { n: "03", t: "Paging & Virtual Memory", why: "In 4 lectures + 2 past papers", on: 0, weak: false },
];

export function Hero() {
  return (
    <div className="grid items-center gap-10 py-10 lg:grid-cols-[1.02fr_1fr] lg:gap-14 lg:py-14">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.14em] text-accent">For last-minute exam prep</div>
        <h1 className="font-display mb-5 mt-4 text-5xl font-bold leading-none tracking-tighter text-ink sm:text-6xl lg:text-[68px]">
          Your notes, turned into <em className="font-semibold italic text-accent">what to study tonight.</em>
        </h1>
        <p className="mb-7 max-w-[520px] text-lg leading-relaxed text-muted">
          Upload your lecture slides, notes and past papers. AURA finds every topic, ranks what&apos;s most likely to
          come, and quizzes you until you actually know it.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={START_HREF} className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3.5 text-[15px] font-semibold text-on-accent">
            Upload your notes: it&apos;s free →
          </Link>
          <a href="#how" className="inline-flex items-center rounded-full px-6 py-3.5 text-[15px] font-semibold text-ink ring-[1.5px] ring-inset ring-line">
            See how it works
          </a>
        </div>
        <p className="mt-4 text-[13.5px] text-muted">Any college, any course, any syllabus. Sign in with Google in one click.</p>
        <ul className="mt-7 flex flex-wrap gap-2">
          {FORMATS.map((f) => (
            <li key={f} className="rounded-lg bg-chip px-2.5 py-1.5 text-xs font-semibold text-ink">{f}</li>
          ))}
        </ul>
      </div>

      <div className="relative hidden h-[480px] sm:block" aria-hidden="true">
        <Paper type="PPTX" name="Lecture 3 — Scheduling" pos="left-0 top-0 -rotate-6" dot="bg-bad" w="70%" />
        <Paper type="PDF" name="OS End-sem 2024" pos="left-[120px] top-[34px] rotate-3" dot="bg-accent" w="60%" />
        <Paper type="JPG" name="whiteboard.jpg" pos="left-[260px] top-1.5 -rotate-2" dot="bg-muted" w="80%" />
        <div className="absolute left-10 top-[146px] flex items-center gap-2 text-[13px] font-semibold text-muted">
          ↓ AURA reads it all, diagrams too
        </div>
        <div className="absolute left-[30px] right-0 top-[178px] rounded-2xl border border-line bg-card p-5 shadow-xl">
          <h4 className="font-display text-[17px] font-bold text-ink">Start here: Operating Systems</h4>
          <small className="text-[12.5px] text-muted">18 topics · ranked by exam priority</small>
          <div className="mt-3">
            {ROWS.map((r) => (
              <div key={r.n} className="grid grid-cols-[22px_1fr_96px] items-center gap-3 border-t border-line py-2.5 text-sm">
                <span className="text-xs font-bold text-muted">{r.n}</span>
                <div>
                  <b className="font-semibold text-ink">{r.t}</b>
                  <span className="mt-0.5 block text-xs font-medium text-hot">{r.why}</span>
                </div>
                <Ladder on={r.on} weak={r.weak} />
              </div>
            ))}
          </div>
        </div>
        {/* Sticky note: fixed paper colours on purpose (a physical note stays yellow with dark ink in both themes), so no theme tokens. */}
        <div className="font-display absolute right-0 top-28 w-[190px] rotate-3 rounded bg-[#FFF3C4] px-3.5 py-3 text-[15px] font-semibold leading-snug text-[#1B1A17] shadow-lg">
          Exam in 2 days. 3 hours tonight. Plan ready ✓
        </div>
      </div>
    </div>
  );
}
