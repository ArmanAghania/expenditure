import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import enCommon from "./locales/en/common.json";
import enSettings from "./locales/en/settings.json";
import enAuth from "./locales/en/auth.json";
import faCommon from "./locales/fa/common.json";
import faSettings from "./locales/fa/settings.json";
import faAuth from "./locales/fa/auth.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { common: enCommon, settings: enSettings, auth: enAuth },
      fa: { common: faCommon, settings: faSettings, auth: faAuth },
    },
    fallbackLng: "en",
    ns: ["common", "settings", "auth"],
    defaultNS: "common",
    detection: {
      // D-02's precedence: an explicit prior user choice (localStorage) wins over
      // the browser default (navigator.language); no querystring/cookie detection.
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "locale",
      caches: ["localStorage"],
    },
    interpolation: { escapeValue: false }, // React already escapes JSX text content
  });

export default i18n;
