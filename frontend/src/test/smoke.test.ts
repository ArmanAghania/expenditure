import { describe, expect, it } from "vitest";

describe("vitest smoke test", () => {
  it("runs and jest-dom matchers are available", () => {
    expect(1 + 1).toBe(2);
    document.body.innerHTML = "<div>hello</div>";
    expect(document.body).toContainHTML("hello");
  });
});
