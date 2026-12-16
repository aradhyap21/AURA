"use client";

import { useState } from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MockBoot } from "@/mocks/MockBoot";
import { AuthProvider } from "@/lib/auth/auth";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }));
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={client}>
        <MockBoot>
          <AuthProvider>
            {children}
            <Toaster />
          </AuthProvider>
        </MockBoot>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
