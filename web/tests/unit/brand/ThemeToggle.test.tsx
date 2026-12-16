import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { describe, expect, it } from "vitest";
import { ThemeToggle } from "@/components/brand/ThemeToggle";

describe("ThemeToggle", () => {
  it("switches between light and dark and updates its label", async () => {
    render(
      <ThemeProvider attribute="class" defaultTheme="light">
        <ThemeToggle />
      </ThemeProvider>,
    );
    const toDark = await screen.findByRole("button", { name: "Switch to dark theme" });
    await userEvent.click(toDark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(await screen.findByRole("button", { name: "Switch to light theme" })).toBeInTheDocument();
  });
});
