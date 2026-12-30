import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GuestWorkspace } from "@/components/workspace/GuestWorkspace";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

describe("guest workspace", () => {
  beforeEach(() => localStorage.clear());

  it("lets a visitor add and move a task without signing in, then restores it", async () => {
    const page = render(<GuestWorkspace />);
    fireEvent.change(screen.getByLabelText("New task title"), { target: { value: "Pay a bill" } });
    fireEvent.click(screen.getByRole("button", { name: /add task/i }));
    fireEvent.click(screen.getByRole("button", { name: "Move Pay a bill to In progress" }));
    await waitFor(() =>
      expect(localStorage.getItem("syncboard_guest_tasks_v1")).toContain(
        '"title":"Pay a bill","column":1',
      ),
    );
    page.unmount();
    render(<GuestWorkspace />);
    expect(await screen.findByText("Pay a bill")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move Pay a bill to Done" })).toBeTruthy();
  });

  it("changes the product preview when a feature is selected", () => {
    render(<GuestWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Keep moving" }));
    expect(screen.getByText("See the work move")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep moving" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });
});
