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

// The rail is chrome, not routing — stub it so the test asserts ROUTING only (its own render
// + active-lit + gamification gate are covered by NavRail.test).
vi.mock("./NavRail", () => ({ NavRail: () => null }));

// Sentinels for the two new routes so the test asserts registration/ordering without
// exercising VerifyEmailPage's allauth POST or NotFoundPage's i18n/Masthead.
vi.mock("../features/auth-shell/VerifyEmailPage", () => ({
  VerifyEmailPage: () => <div data-testid="verify-email-page">VERIFY EMAIL</div>,
}));
vi.mock("../components/NotFoundPage", () => ({
  NotFoundPage: () => <div data-testid="not-found-page">NOT FOUND</div>,
}));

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

  it("renders the public VerifyEmailPage at /verify-email/:key", () => {
    renderAt("/verify-email/some-key-123");
    expect(screen.getByTestId("verify-email-page")).toBeInTheDocument();
  });

  it("renders the 404 NotFoundPage for an unknown path (catch-all is LAST)", () => {
    renderAt("/no-such-route");
    expect(screen.getByTestId("not-found-page")).toBeInTheDocument();
    // The catch-all must not swallow real routes.
    expect(screen.queryByTestId("front-page")).not.toBeInTheDocument();
  });
});
