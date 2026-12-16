import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

export default function Home() {
  return (
    <main className="flex items-center justify-between p-6">
      <Logo />
      <ThemeToggle />
    </main>
  );
}
