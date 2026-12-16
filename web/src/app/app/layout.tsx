import { RequireAuth } from "@/lib/auth/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <div className="min-h-screen bg-bg">{children}</div>
    </RequireAuth>
  );
}
