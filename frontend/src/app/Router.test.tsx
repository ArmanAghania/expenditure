import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { useAuthStore } from "../auth/authStore";
import { AppRouter } from "./Router";

// Route consolidation (D-02): `/` renders the merged almanac FrontPage and `/net-worth` redirects
// there with `replace` (T-15-17: existing bookmarks keep working, no back-button trap). We mock the
// heavy leaves so the test asserts ROUTING only — FrontPage becomes a sentinel (its own composition
// + hooks are covered by FrontPage.test), the AppBar chrome is stubbed out, and ProtectedRoute is a
// pass-through so no auth/refresh flow is exercised here.
vi.mock("../features/frontpage/FrontPage", () => ({
  FrontPage: () => <div data-testid="front-page">FRONT PAGE</div>,
}));

vi.mock("./AppBar", () => ({ AppBar: () => null }));

vi.mock("../auth/ProtectedRoute", () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRouter />
    </MemoryRouter>,
  );
}

describe("AppRouter — route consolidation (D-02)", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
  });

  it("renders the merged FrontPage at /", () => {
    renderAt("/");
    expect(screen.getByTestId("front-page")).toBeInTheDocument();
  });

  it("redirects /net-worth to / and renders the FrontPage there", () => {
    renderAt("/net-worth");
    // The <Navigate to="/" replace /> resolves synchronously, so the front page renders.
    expect(screen.getByTestId("front-page")).toBeInTheDocument();
  });
});
