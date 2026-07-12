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
});
