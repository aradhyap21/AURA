"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, LogOut, Settings } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "@/lib/auth/auth";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface Crumb { label: string; href?: string }

export function AppHeader({ crumbs, slot }: { crumbs: Crumb[]; slot?: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const initial = (user?.name ?? "?").trim().charAt(0).toUpperCase();
  return (
    <header className="border-b border-line bg-bg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/app" aria-label="AURA home" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          <Logo />
        </Link>
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-ink">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="size-3.5 text-muted" aria-hidden />}
                {c.href && i < crumbs.length - 1 ? (
                  <Link href={c.href} className="underline-offset-4 hover:underline">{c.label}</Link>
                ) : (
                  <span aria-current={i === crumbs.length - 1 ? "page" : undefined} className="font-medium">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="flex items-center gap-2">
          {slot}
          <ThemeToggle />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Account menu"
              className="inline-flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {initial}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => router.push("/app/settings")}>
                <Settings aria-hidden /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={async () => { await signOut(); router.replace("/login"); }}>
                <LogOut aria-hidden /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
