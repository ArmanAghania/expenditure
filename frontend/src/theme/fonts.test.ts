import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Static source assertion (UITH-02): jsdom cannot render fonts, so we prove the
// five @fontsource side-effect imports are present in main.tsx — the injection
// point for the self-hosted @font-face rules. Critically this guards against a
// regression of RESEARCH Pitfall 1: @fontsource-variable/vazirmatn was installed
// but never imported, so Persian rendered via system fallback.
const mainSource = readFileSync(
  path.resolve(__dirname, "../main.tsx"),
  "utf8",
);

describe("main.tsx @fontsource imports", () => {
  it("imports the Vazirmatn variable face (previously missing — closes Pitfall 1)", () => {
    expect(mainSource).toContain('import "@fontsource-variable/vazirmatn"');
  });

  it("imports Playfair Display weight 400", () => {
    expect(mainSource).toContain('import "@fontsource/playfair-display/400.css"');
  });

  it("imports Playfair Display weight 600", () => {
    expect(mainSource).toContain('import "@fontsource/playfair-display/600.css"');
  });

  it("imports JetBrains Mono weight 400", () => {
    expect(mainSource).toContain('import "@fontsource/jetbrains-mono/400.css"');
  });

  it("imports JetBrains Mono weight 600", () => {
    expect(mainSource).toContain('import "@fontsource/jetbrains-mono/600.css"');
  });
});
