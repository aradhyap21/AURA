import { Logo } from "@/components/brand/Logo";

export function SiteFooter() {
  return (
    <footer className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pb-10 pt-7 text-[13.5px] text-muted">
      <Logo className="!text-xl" />
      <div className="flex-1" />
      <span>Privacy</span>
      <span>Terms</span>
      <span>Contact</span>
      <span>B.Tech research project</span>
    </footer>
  );
}
