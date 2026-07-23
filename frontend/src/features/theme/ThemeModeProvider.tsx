import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

// D-03 mode state machine (RESEARCH §Pattern 3). Twins LocaleProvider's
// guarded-context idiom: a synchronous localStorage read in the useState
// initializer (FOUC-safe — never a useEffect read, which would flash on reload)
// plus a matchMedia change listener kept in lockstep for the "system" choice.
type Mode = "light" | "dark" | "system";
type ThemeModeCtx = {
  mode: Mode;
  resolvedMode: "light" | "dark";
  setMode: (m: Mode) => void;
};

const ThemeModeContext = createContext<ThemeModeCtx | null>(null);

// The DARK identity default, used when no ThemeModeProvider is mounted above.
// LocaleProvider reads useThemeMode().resolvedMode; making the hook degrade to
// this default (rather than throwing) lets LocaleProvider render standalone in
// the many existing unit tests that wrap it without the theme provider — they
// keep rendering under the unchanged dark almanac theme. The real app always
// mounts ThemeModeProvider outermost (App.tsx), so the live context wins there.
const DEFAULT_MODE_CTX: ThemeModeCtx = {
  mode: "system",
  resolvedMode: "dark",
  setMode: () => {},
};

export const useThemeMode = () => useContext(ThemeModeContext) ?? DEFAULT_MODE_CTX;

// T-18-01 (Tampering): the persisted value is attacker-controllable client
// storage — validate it against the union before use. It only ever selects a
// palette (never interpolated into markup), so no XSS surface.
const read = (): Mode => {
  const v = localStorage.getItem("theme-mode");
  return v === "light" || v === "dark" || v === "system" ? v : "system";
};

// DARK is the almanac identity default: we key off `prefers-color-scheme: light`
// (NOT `dark`) so an unset / no-preference OS resolves `system` → dark, and light
// applies ONLY when the OS explicitly prefers light (RESEARCH §Pattern 3).
const prefersLight = () => window.matchMedia("(prefers-color-scheme: light)").matches;

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(read); // SYNC first render → no FOUC flip
  const [sysLight, setSysLight] = useState(prefersLight);

  // Keep the resolved system value in lockstep with the OS preference — mirrors
  // LocaleProvider's single side-effecting effect.
  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => setSysLight(mql.matches);
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, []);

  const systemResolved: "light" | "dark" = sysLight ? "light" : "dark";
  const resolvedMode: "light" | "dark" = mode === "system" ? systemResolved : mode;

  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem("theme-mode", m);
  };

  return (
    <ThemeModeContext.Provider value={{ mode, resolvedMode, setMode }}>
      {children}
    </ThemeModeContext.Provider>
  );
}
