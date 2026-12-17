"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/lib/auth/auth";
import { createUnauthorizedHandler, type UnauthorizedDeps } from "@/lib/auth/unauthorized";
import { Toaster } from "@/components/ui/sonner";

// The handler reads the latest sign-out and router at the time a request fails.
let currentDeps: UnauthorizedDeps | null = null;
const onUnauthorized = createUnauthorizedHandler(() => currentDeps);

/** The QueryClient sits inside the AuthProvider so a 401 anywhere can sign the user out and go to /login. */
function QueryShell({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  const router = useRouter();
  useEffect(() => {
    currentDeps = { signOut, redirect: (to) => router.replace(to), currentPath: () => window.location.pathname + window.location.search + window.location.hash };
    return () => { currentDeps = null; };
  }, [signOut, router]);
  const [client] = useState(() => new QueryClient({
    queryCache: new QueryCache({ onError: onUnauthorized }),
    mutationCache: new MutationCache({ onError: onUnauthorized }),
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  }));
  return <QueryClientProvider client={client}>{children}<Toaster /></QueryClientProvider>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <AuthProvider>
        <QueryShell>{children}</QueryShell>
      </AuthProvider>
    </ThemeProvider>
  );
}
