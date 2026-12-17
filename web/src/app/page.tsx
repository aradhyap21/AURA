import type { Metadata } from "next";
import { SiteNav } from "@/components/landing/SiteNav";
import { Hero } from "@/components/landing/Hero";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { BloomStairs } from "@/components/landing/BloomStairs";
import { WhyAura } from "@/components/landing/WhyAura";
import { AnyCourse } from "@/components/landing/AnyCourse";
import { FinalCta } from "@/components/landing/FinalCta";
import { SiteFooter } from "@/components/landing/SiteFooter";

const TITLE = "AURA — Your notes, turned into what to study tonight";
const DESC =
  "Upload your lecture slides, notes and past papers. AURA finds every topic, ranks what's most likely to come, and quizzes you until you know it.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESC,
  openGraph: { title: TITLE, description: DESC, type: "website" },
};

export default function Home() {
  return (
    <>
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <SiteNav />
        <main>
          <Hero />
        </main>
      </div>
      <HowItWorks />
      <BloomStairs />
      <WhyAura />
      <AnyCourse />
      <FinalCta />
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <SiteFooter />
      </div>
    </>
  );
}
