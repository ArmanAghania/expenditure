import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeModeProvider, useThemeMode } from "./ThemeModeProvider";

// Drives window.matchMedia so we can assert the DARK identity default: `system`
// resolves to light ONLY when the OS explicitly prefers light. `prefersLight`
// models `matchMedia("(prefers-color-scheme: light)").matches`.
function stubMatchMedia(prefersLight: boolean) {
  const listeners = new Set<() => void>();
  const mql = {
    matches: prefersLight,
    media: "(prefers-color-scheme: light)",
    addEventListener: (_: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    // legacy fallbacks — unused by the provider but kept for MediaQueryList shape
    addListener: (cb: () => void) => listeners.add(cb),
    removeListener: (cb: () => void) => listeners.delete(cb),
    dispatchEvent: () => true,
    onchange: null,
  } as unknown as MediaQueryList;
  vi.spyOn(window, "matchMedia").mockReturnValue(mql);
  return mql;
}

function Probe() {
  const { mode, resolvedMode, setMode } = useThemeMode();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="resolved">{resolvedMode}</span>
      <button onClick={() => setMode("light")}>go-light</button>
    </div>
  );
}

function renderProvider() {
  return render(
    <ThemeModeProvider>
      <Probe />
    </ThemeModeProvider>,
  );
}

describe("ThemeModeProvider / useThemeMode (FOUC-safe mode state machine)", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("defaults mode to 'system' when localStorage has no theme-mode key", () => {
    stubMatchMedia(false);
    renderProvider();
    expect(screen.getByTestId("mode").textContent).toBe("system");
  });

  it("ignores a tampered value outside light|dark|system and falls back to 'system'", () => {
    // T-18-01: theme-mode is attacker-controllable client storage — validate the union.
    localStorage.setItem("theme-mode", "purple");
    stubMatchMedia(false);
    renderProvider();
    expect(screen.getByTestId("mode").textContent).toBe("system");
  });

  it("resolves 'system' to 'light' when the OS explicitly prefers light", () => {
    stubMatchMedia(true);
    renderProvider();
    expect(screen.getByTestId("mode").textContent).toBe("system");
    expect(screen.getByTestId("resolved").textContent).toBe("light");
  });

  it("resolves 'system' to the DARK identity default when the OS has no preference", () => {
    // matchMedia("(prefers-color-scheme: light)").matches === false → dark (not light).
    stubMatchMedia(false);
    renderProvider();
    expect(screen.getByTestId("resolved").textContent).toBe("dark");
  });

  it("persists an explicit setMode('light') to localStorage and flips resolvedMode", async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    renderProvider();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "go-light" }));
    });

    expect(localStorage.getItem("theme-mode")).toBe("light");
    expect(screen.getByTestId("mode").textContent).toBe("light");
    expect(screen.getByTestId("resolved").textContent).toBe("light");
  });

  it("reads the stored mode synchronously on first render (no post-mount FOUC flip)", () => {
    // An explicit stored 'dark' must be dark on the FIRST committed render — even
    // though the OS prefers light — proving the read is in useState, not useEffect.
    localStorage.setItem("theme-mode", "dark");
    stubMatchMedia(true);
    renderProvider();
    expect(screen.getByTestId("mode").textContent).toBe("dark");
    expect(screen.getByTestId("resolved").textContent).toBe("dark");
  });
});
