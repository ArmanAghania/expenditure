import { describe, expect, it } from "vitest";
import { createAppTheme } from "./index";

// Wave 0 unit test for UITH-01 (almanac palette + type scale + shape/hairline) and the
// figure-family/ligature half of UITH-02. jsdom cannot render fonts, so these are pure
// theme-object assertions; the visual (Persian-digit tabular alignment) gate lives in the
// /dev/almanac gallery checkpoint (plan 13-04). Every hex is verified verbatim against
// .planning/design/ALMANAC-DESIGN-SYSTEM.md.

const FIGURE_STACK = '"JetBrains Mono", "Vazirmatn Variable", monospace';

describe("createAppTheme — almanac palette (UITH-01)", () => {
  const theme = createAppTheme("ltr");

  it("maps the almanac background/text/error tokens onto MUI slots", () => {
    expect(theme.palette.mode).toBe("dark");
    expect(theme.palette.background.default).toBe("#0C1330");
    expect(theme.palette.background.paper).toBe("#111A3D");
    expect(theme.palette.error.main).toBe("#D06D63");
    expect(theme.palette.text.primary).toBe("#F2ECD8");
  });

  it("exposes the custom gold/turq/grow/leaf palette entries", () => {
    expect(theme.palette.gold.main).toBe("#E3C06A");
    expect(theme.palette.leaf.main).toBe("rgba(227,192,106,.22)");
    expect(theme.palette.turq.main).toBeDefined();
    expect(theme.palette.grow.main).toBeDefined();
  });

  it("never uses the identity gold as MUI primary", () => {
    expect(theme.palette.primary.main).not.toBe(theme.palette.gold.main);
  });
});

describe("createAppTheme — type scale (UITH-01 / UITH-02)", () => {
  const theme = createAppTheme("ltr");

  it("registers the 5-variant scale's three custom variants", () => {
    expect(theme.typography.microLabel).toBeDefined();
    expect(theme.typography.sectionHeading).toBeDefined();
    expect(theme.typography.headlineFigure).toBeDefined();
  });

  it("routes the mono micro-label to JetBrains Mono and the headline figure to Playfair", () => {
    expect(theme.typography.microLabel.fontFamily).toContain("JetBrains Mono");
    expect(theme.typography.headlineFigure.fontFamily).toContain("Playfair Display");
  });

  it("uses the Persian-digit figure fallback stack with ligatures OFF", () => {
    // The mono figure stack must fall through Latin→JetBrains Mono, Persian→Vazirmatn.
    expect(theme.typography.microLabel.fontFamily).toBe(FIGURE_STACK);
    expect(theme.typography.microLabel.fontVariantNumeric).toBe("tabular-nums");
    // Code ligatures disabled so "->"/"!=" never appear in money (D-02).
    expect(theme.typography.microLabel.fontFeatureSettings).toContain('"liga" 0');
  });
});

describe("createAppTheme — Button/surface overrides (D-14-01 / UICO-01)", () => {
  const theme = createAppTheme("ltr");
  type StyleCallback = (props: {
    theme: ReturnType<typeof createAppTheme>;
  }) => Record<string, unknown>;

  it("styles the outlined (manuscript default) Button with a leaf hairline + ivory text", () => {
    const outlined = theme.components?.MuiButton?.styleOverrides?.outlined as StyleCallback;
    expect(outlined).toBeTypeOf("function");
    const style = outlined({ theme });
    expect(style.borderColor).toBe(theme.palette.leaf.main);
    expect(style.color).toBe(theme.palette.text.primary);
  });

  it("keeps turq (never identity gold) as the contained-primary fill", () => {
    expect(theme.palette.primary.main).toBe("#48C4B0");
    expect(theme.palette.primary.main).not.toBe(theme.palette.gold.main);
  });

  it("carries the Chip + Dialog panel overrides (leaf hairline surfaces)", () => {
    const chipOutlined = theme.components?.MuiChip?.styleOverrides?.outlined as StyleCallback;
    expect(chipOutlined).toBeTypeOf("function");
    expect(chipOutlined({ theme }).borderColor).toBe(theme.palette.leaf.main);
    expect(theme.components?.MuiDialogTitle).toBeDefined();
    expect(theme.components?.MuiCard).toBeDefined();
  });
});

describe("createAppTheme — light 'ivory paper' variant (UISC-04 / D-03)", () => {
  it("maps the ivory-paper light deltas when mode='light'", () => {
    const theme = createAppTheme("ltr", "light");
    expect(theme.palette.mode).toBe("light");
    expect(theme.palette.background.default).toBe("#F4EEDD");
    expect(theme.palette.background.paper).toBe("#EAE3CF");
    expect(theme.palette.text.primary).toBe("#0C1330");
  });

  it("keeps the dark almanac palette as the identity default (no mode arg)", () => {
    const theme = createAppTheme("ltr");
    expect(theme.palette.mode).toBe("dark");
    expect(theme.palette.background.default).toBe("#0C1330");
  });
});

// UIQA-01 contrast regression lock. Every hex below was recomputed (WCAG 2.x) against the
// LIGHTEST ground it renders on — the parchment card/table surface #EAE3CF (the worse of
// ivory #F4EEDD / parchment) — and clears AA-normal 4.5:1. These assertions fail loudly if
// a future edit silently re-lightens an ink back below AA.
describe("createAppTheme — light AA figure/link inks (UIQA-01 regression lock)", () => {
  const theme = createAppTheme("ltr", "light");

  // WCAG relative-luminance contrast, computed from hex (no browser needed).
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const ratio = (a: string, b: string) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const IVORY = "#F4EEDD"; // background.default
  const PARCHMENT = "#EAE3CF"; // background.paper (worse ground)

  it("locks the darkened figure inks that fell below AA in the UIQA-01 audit", () => {
    expect(theme.palette.gold.main).toBe("#7A5A1C");
    expect(theme.palette.gold.dark).toBe("#63481A");
    expect(theme.palette.grow.main).toBe("#5C6626");
    expect(theme.palette.error.main).toBe("#A63E36");
  });

  it("every light figure ink clears AA-normal 4.5:1 on BOTH ivory and parchment", () => {
    for (const ink of [
      theme.palette.gold.main,
      theme.palette.grow.main,
      theme.palette.error.main,
    ]) {
      expect(ratio(ink, IVORY)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(ink, PARCHMENT)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("darkens light-mode primary-colored Link TEXT to the AA text-turquoise ink (BLOCKER)", () => {
    type StyleCallback = (props: {
      theme: ReturnType<typeof createAppTheme>;
      ownerState: { color?: string };
    }) => Record<string, unknown>;
    const linkRoot = theme.components?.MuiLink?.styleOverrides?.root as StyleCallback;
    expect(linkRoot).toBeTypeOf("function");

    // color="primary" (and the implicit default `undefined`) get the darkened ink.
    const primaryStyle = linkRoot({ theme, ownerState: { color: "primary" } });
    expect(primaryStyle.color).toBe("#1F6F62");
    expect(linkRoot({ theme, ownerState: {} }).color).toBe("#1F6F62");

    // The turquoise text ink itself clears AA-normal on both light grounds…
    expect(ratio("#1F6F62", IVORY)).toBeGreaterThanOrEqual(4.5);
    expect(ratio("#1F6F62", PARCHMENT)).toBeGreaterThanOrEqual(4.5);
    // …and it is NOT the illegible turq fill hex (which stays for contained buttons only).
    expect(primaryStyle.color).not.toBe("#48C4B0");
    expect(theme.palette.primary.main).toBe("#48C4B0");
  });

  it("leaves the dark theme's Link untouched (byte-identical dark render)", () => {
    type StyleCallback = (props: {
      theme: ReturnType<typeof createAppTheme>;
      ownerState: { color?: string };
    }) => Record<string, unknown>;
    const darkTheme = createAppTheme("ltr", "dark");
    const linkRoot = darkTheme.components?.MuiLink?.styleOverrides?.root as StyleCallback;
    // Dark mode returns no override → link keeps the AA-safe turq-on-ink default.
    expect(linkRoot({ theme: darkTheme, ownerState: { color: "primary" } })).toEqual({});
  });
});

describe("createAppTheme — direction-agnostic (RTL contract)", () => {
  it("builds the rtl theme without throwing", () => {
    expect(() => createAppTheme("rtl")).not.toThrow();
  });

  it("carries no hardcoded physical-direction props in either direction", () => {
    for (const dir of ["ltr", "rtl"] as const) {
      const theme = createAppTheme(dir);
      const serialized = JSON.stringify([theme.components, theme.typography]);
      expect(serialized).not.toMatch(/"(left|right)"/);
      expect(serialized).not.toMatch(/row-reverse/);
    }
  });
});
