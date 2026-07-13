import { describe, expect, it, beforeEach } from "vitest";
import i18n from "./index";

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
});
