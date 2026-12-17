import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { SubjectFile } from "@/lib/api/types";
import { ProcessingPanel } from "@/components/upload/ProcessingPanel";

let files: Partial<SubjectFile>[] = [];
vi.mock("@/lib/api/hooks", () => ({
  useFiles: () => ({ data: files }),
  useRetryFile: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteFile: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const base = { id: "f1", name: "notes.pdf", kind: "pdf", stage: "diagrams" } as const;
const wrap = () => render(<QueryClientProvider client={new QueryClient()}><ProcessingPanel subjectId="s" /></QueryClientProvider>);

describe("ProcessingPanel", () => {
  it("shows an indeterminate bar and 'Building topics' when progress is null", () => {
    files = [{ ...base, progress: null, detail: "Building topics" }];
    wrap();
    expect(screen.getByText("Building topics", { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByText("Diagrams")).toBeNull();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuetext", "Working…");
    expect(bar).not.toHaveAttribute("aria-valuenow");
  });
  it("shows a determinate bar and 'Diagrams' otherwise", () => {
    files = [{ ...base, progress: { done: 1, total: 4 }, detail: "Diagram 1 of 4" }];
    wrap();
    expect(screen.getByText("Diagrams")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
  });
});
