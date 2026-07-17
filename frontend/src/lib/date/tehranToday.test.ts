import { describe, expect, it } from "vitest";
import { tehranToday } from "./tehranToday";

describe("tehranToday", () => {
  it("returns an ISO YYYY-MM-DD string", () => {
    expect(tehranToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("uses the Asia/Tehran boundary, not UTC (WR-03)", () => {
    // 2026-07-17T22:30:00Z is still July 17 in UTC, but Tehran (UTC+3:30) has
    // already rolled to July 18 (02:00 local). The UTC slice would say the 17th.
    const instant = new Date("2026-07-17T22:30:00Z");
    expect(tehranToday(instant)).toBe("2026-07-18");
    expect(instant.toISOString().slice(0, 10)).toBe("2026-07-17"); // the old, wrong boundary
  });

  it("agrees with UTC when the Tehran offset does not cross midnight", () => {
    const instant = new Date("2026-07-17T12:00:00Z"); // 15:30 Tehran, same day
    expect(tehranToday(instant)).toBe("2026-07-17");
  });
});
