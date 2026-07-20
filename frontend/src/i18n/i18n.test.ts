import { describe, expect, it, beforeEach } from "vitest";
import i18n from "./index";
import enFrontpage from "./locales/en/frontpage.json";
import faFrontpage from "./locales/fa/frontpage.json";

// Flatten a nested translation object to dotted leaf keys, for parity checks.
function leafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v !== null && typeof v === "object"
      ? leafKeys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe("i18n resources", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("resolves English strings from all three namespaces", () => {
    expect(i18n.t("common:signOut")).toBe("Sign out");
    expect(i18n.t("settings:saveButton")).toBe("Save changes");
    expect(i18n.t("auth:loginHeading")).toBe("Log in");
  });

  it("resolves Persian strings from all three namespaces", async () => {
    await i18n.changeLanguage("fa");
    expect(i18n.t("common:signOut")).toBe("خروج");
    expect(i18n.t("settings:saveButton")).toBe("ذخیره تغییرات");
    expect(i18n.t("auth:loginHeading")).toBe("ورود");
  });

  it("resolves the transactions namespace in English", () => {
    expect(i18n.t("transactions:addTransactionCta")).toBe("Add transaction");
  });

  it("resolves the transactions namespace in Persian", async () => {
    await i18n.changeLanguage("fa");
    expect(i18n.t("transactions:addTransactionCta")).toBe("افزودن تراکنش");
  });

  it("resolves the category in-use delete error in both locales", async () => {
    const en = i18n.t("categories:deleteInUseError");
    expect(en).toBeTruthy();
    expect(en).not.toBe("deleteInUseError");
    expect(en).not.toBe("categories:deleteInUseError");
    await i18n.changeLanguage("fa");
    const fa = i18n.t("categories:deleteInUseError");
    expect(fa).toBeTruthy();
    expect(fa).not.toBe("deleteInUseError");
    expect(fa).not.toBe("categories:deleteInUseError");
    expect(fa).not.toBe(en); // fa must be a real translation, not the en fallback
  });

  it("interpolates {{account}} in transfer row strings", async () => {
    expect(i18n.t("transactions:transferToRow", { account: "Savings" })).toBe(
      "Transfer to Savings",
    );
    await i18n.changeLanguage("fa");
    expect(i18n.t("transactions:transferToRow", { account: "Savings" })).toBe(
      "انتقال به Savings",
    );
  });

  it("resolves the cheques/recurring/dashboard namespaces in English", () => {
    expect(i18n.t("cheques:statusCashed")).toBe("Cashed");
    expect(i18n.t("recurring:occurrenceOverdue")).toBe("Overdue");
    expect(i18n.t("dashboard:expectedHeading")).toBe("Expected");
  });

  it("resolves the cheques/recurring/dashboard namespaces in Persian", async () => {
    await i18n.changeLanguage("fa");
    expect(i18n.t("cheques:statusCashed")).toBe("وصول‌شده");
    expect(i18n.t("recurring:occurrenceOverdue")).toBe("معوق");
    expect(i18n.t("dashboard:expectedHeading")).toBe("مورد انتظار");
  });

  it("resolves the new nav labels in common in both locales", async () => {
    expect(i18n.t("common:dashboardMenuItem")).toBe("Dashboard");
    expect(i18n.t("common:chequesMenuItem")).toBe("Cheques");
    expect(i18n.t("common:recurringMenuItem")).toBe("Recurring");
    await i18n.changeLanguage("fa");
    expect(i18n.t("common:dashboardMenuItem")).toBe("داشبورد");
    expect(i18n.t("common:chequesMenuItem")).toBe("چک‌ها");
    expect(i18n.t("common:recurringMenuItem")).toBe("تکرارشونده");
  });

  it("resolves Persian plural forms for asset coin/share quantity rows (WR-01)", async () => {
    // AssetsPage renders coin/share quantities with a `count`, so i18next resolves
    // through _one/_other. The FA file must define those suffixed forms or the row
    // falls back to the English unit word in the PRIMARY locale.
    await i18n.changeLanguage("fa");
    expect(i18n.t("assets:row.coins", { amount: "1", count: 1 })).toBe("1 عدد");
    expect(i18n.t("assets:row.coins", { amount: "3", count: 2 })).toBe("3 عدد");
    expect(i18n.t("assets:row.shares", { amount: "1", count: 1 })).toBe("1 سهم");
    expect(i18n.t("assets:row.shares", { amount: "5", count: 2 })).toBe("5 سهم");
    // Regression guard: the count keys must NOT fall back to the English unit words.
    expect(i18n.t("assets:row.coins", { amount: "3", count: 2 })).not.toContain("coin");
    expect(i18n.t("assets:row.shares", { amount: "5", count: 2 })).not.toContain("share");
  });

  it("uses i18next plurals for dashboard relative-time count keys", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t("dashboard:relativeInDays", { count: 1 })).toBe("in 1 day");
    expect(i18n.t("dashboard:relativeInDays", { count: 3 })).toBe("in 3 days");
    // Persian resolves to its single form for both plural categories; digit
    // localization is a display-layer concern (i18next interpolates the raw count).
    await i18n.changeLanguage("fa");
    expect(i18n.t("dashboard:relativeInDays", { count: 1 })).toBe("1 روز دیگر");
    expect(i18n.t("dashboard:relativeInDays", { count: 3 })).toBe("3 روز دیگر");
  });

  it("resolves the frontpage editorial namespace in both locales", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t("frontpage:lede.flat", { total: "$5" })).toBe(
      "Your net worth stands at $5.",
    );
    expect(i18n.t("frontpage:movers.heading")).toBe("This period");
    expect(i18n.t("frontpage:heading.yearWheel")).toBe("The financial year");

    await i18n.changeLanguage("fa");
    const fa = i18n.t("frontpage:lede.flat", { total: "۵" });
    expect(fa).toContain("ارزش خالص");
    expect(fa).not.toBe("frontpage:lede.flat"); // real translation, not the key
    expect(i18n.t("frontpage:movers.heading")).toBe("این دوره");
    // ZWNJ (U+200C) must be preserved in the compound Persian word.
    expect(i18n.t("frontpage:pullQuote.heaviestSpend", { month: "دی" })).toContain(
      "‌",
    );
  });

  it("has en/fa key parity for the frontpage namespace", () => {
    expect(leafKeys(enFrontpage).sort()).toEqual(leafKeys(faFrontpage).sort());
  });
});
