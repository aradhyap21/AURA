"use client";

import { useEffect, useState } from "react";

const mockMode = () => process.env.NEXT_PUBLIC_API_MODE !== "http";

/** Starts the MSW worker in mock mode and renders children only once it is ready. */
export function MockBoot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(() => !mockMode());
  useEffect(() => {
    if (!mockMode()) return;
    let cancelled = false;
    (async () => {
      try {
        const { worker } = await import("./browser");
        await worker.start({ onUnhandledRequest: "bypass", serviceWorker: { url: "/mockServiceWorker.js" } });
      } catch (e) {
        console.error("Mock API failed to start", e);
      }
      if (!cancelled) setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);
  if (!ready) return null;
  return <>{children}</>;
}
