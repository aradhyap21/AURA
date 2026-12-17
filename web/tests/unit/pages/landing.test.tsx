import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";

describe("landing", () => {
  it("has the H1", () => {
    render(<Home />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("Your notes, turned into");
    expect(h1.textContent).toContain("what to study tonight.");
  });
  it("primary CTA goes to login with next", () => {
    render(<Home />);
    expect(screen.getByRole("link", { name: /Upload your notes: it's free/ })).toHaveAttribute(
      "href",
      "/login?next=/app/subjects/new",
    );
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });
  it("has no testimonials or user counts", () => {
    const { container } = render(<Home />);
    expect(container.textContent).not.toMatch(/testimonial|students use|\d{2,},?\d{3}\+? students|thehelpers/i);
  });
  it("comparison table has 5 body rows", () => {
    render(<Home />);
    expect(screen.getByRole("columnheader", { name: "Typical notes & PYQ sites" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(6);
  });
});
