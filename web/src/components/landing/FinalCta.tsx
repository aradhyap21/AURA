import Link from "next/link";
import { START_HREF } from "./Cta";

export function FinalCta() {
  return (
    <div className="mx-auto max-w-[1160px] px-5 py-20 text-center sm:px-8">
      <h2 className="font-display mb-4 text-4xl font-bold leading-[1.02] tracking-tighter text-ink sm:text-5xl lg:text-[56px]">
        The exam is coming.
        <br />
        <em className="font-semibold italic text-accent">Start with what matters.</em>
      </h2>
      <p className="mb-7 text-[17px] text-muted">Free to use. No college or syllabus list to pick from. Just your notes.</p>
      <Link href={START_HREF} className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3.5 text-[15px] font-semibold text-on-accent">
        Upload your notes →
      </Link>
    </div>
  );
}
