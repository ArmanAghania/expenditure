import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router";
import { useAuthStore } from "./authStore";
import { ProtectedRoute } from "./ProtectedRoute";

function renderWithRoute() {
  return render(
    <MemoryRouter initialEntries={["/settings"]}>
      <Routes>
        <Route path="/login" element={<div>login page</div>} />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <div>settings content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    useAuthStore.setState({ accessToken: null, status: "checking" });
  });

  it("renders nothing (no redirect) while status is checking", () => {
    renderWithRoute();
    expect(screen.queryByText("login page")).not.toBeInTheDocument();
    expect(screen.queryByText("settings content")).not.toBeInTheDocument();
  });

  it("redirects to /login once status is unauthenticated", () => {
    useAuthStore.setState({ accessToken: null, status: "unauthenticated" });
    renderWithRoute();
    expect(screen.getByText("login page")).toBeInTheDocument();
  });

  it("renders children once status is authenticated", () => {
    useAuthStore.setState({ accessToken: "fake-token", status: "authenticated" });
    renderWithRoute();
    expect(screen.getByText("settings content")).toBeInTheDocument();
  });
});
