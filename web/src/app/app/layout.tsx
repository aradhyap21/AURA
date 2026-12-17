import { Suspense } from "react";
import { MockBoot } from "@/mocks/MockBoot";
import { RequireAuth } from "@/lib/auth/auth";

// MockBoot gates only /app (in mock mode it waits for the API worker), so / and /login render on the server.
// RequireAuth reads the pathname (runtime data), so it sits inside a Suspense boundary: the build can then
// prerender the shell in http mode, where nothing gates rendering behind the mock worker.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div role="status" aria-label="Loading" className="min-h-screen" />}>
      <MockBoot>
        <RequireAuth>
          <div className="min-h-screen bg-bg">{children}</div>
        </RequireAuth>
      </MockBoot>
    </Suspense>
  );
}
