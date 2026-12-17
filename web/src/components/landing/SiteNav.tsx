import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";
import { START_HREF } from "./Cta";

export function SiteNav() {
  return (
    <nav aria-label="Main" className="flex items-center gap-4 py-5 sm:gap-7">
      <Link href="/" aria-label="AURA home">
        <Logo />
      </Link>
      <a href="#how" className="hidden text-sm text-muted hover:text-ink md:inline">How it works</a>
      <a href="#bloom" className="hidden text-sm text-muted hover:text-ink md:inline">Bloom levels</a>
      <a href="#why" className="hidden text-sm text-muted hover:text-ink md:inline">Why AURA</a>
      <div className="flex-1" />
      <ThemeToggle />
      <Link href="/login" className="text-sm text-muted hover:text-ink">Log in</Link>
      <Link href={START_HREF} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-on-accent">
        Start free
      </Link>
    </nav>
  );
}
