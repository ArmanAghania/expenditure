import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import enCommon from "./locales/en/common.json";
import enSettings from "./locales/en/settings.json";
import enAuth from "./locales/en/auth.json";
import enAccounts from "./locales/en/accounts.json";
import enCategories from "./locales/en/categories.json";
import enTransactions from "./locales/en/transactions.json";
import enNotifications from "./locales/en/notifications.json";
import enCheques from "./locales/en/cheques.json";
import enRecurring from "./locales/en/recurring.json";
import enDashboard from "./locales/en/dashboard.json";
import enAttachments from "./locales/en/attachments.json";
import enAssets from "./locales/en/assets.json";
import enNetworth from "./locales/en/networth.json";
import enGoals from "./locales/en/goals.json";
import enPredictions from "./locales/en/predictions.json";
import enAchievements from "./locales/en/achievements.json";
import enFrontpage from "./locales/en/frontpage.json";
import faCommon from "./locales/fa/common.json";
import faSettings from "./locales/fa/settings.json";
import faAuth from "./locales/fa/auth.json";
import faAccounts from "./locales/fa/accounts.json";
import faCategories from "./locales/fa/categories.json";
import faTransactions from "./locales/fa/transactions.json";
import faNotifications from "./locales/fa/notifications.json";
import faCheques from "./locales/fa/cheques.json";
import faRecurring from "./locales/fa/recurring.json";
import faDashboard from "./locales/fa/dashboard.json";
import faAttachments from "./locales/fa/attachments.json";
import faAssets from "./locales/fa/assets.json";
import faNetworth from "./locales/fa/networth.json";
import faGoals from "./locales/fa/goals.json";
import faPredictions from "./locales/fa/predictions.json";
import faAchievements from "./locales/fa/achievements.json";
import faFrontpage from "./locales/fa/frontpage.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        settings: enSettings,
        auth: enAuth,
        accounts: enAccounts,
        categories: enCategories,
        transactions: enTransactions,
        notifications: enNotifications,
        cheques: enCheques,
        recurring: enRecurring,
        dashboard: enDashboard,
        attachments: enAttachments,
        assets: enAssets,
        networth: enNetworth,
        goals: enGoals,
        predictions: enPredictions,
        achievements: enAchievements,
        frontpage: enFrontpage,
      },
      fa: {
        common: faCommon,
        settings: faSettings,
        auth: faAuth,
        accounts: faAccounts,
        categories: faCategories,
        transactions: faTransactions,
        notifications: faNotifications,
        cheques: faCheques,
        recurring: faRecurring,
        dashboard: faDashboard,
        attachments: faAttachments,
        assets: faAssets,
        networth: faNetworth,
        goals: faGoals,
        predictions: faPredictions,
        achievements: faAchievements,
        frontpage: faFrontpage,
      },
    },
    fallbackLng: "en",
    ns: ["common", "settings", "auth", "accounts", "categories", "transactions", "notifications", "cheques", "recurring", "dashboard", "attachments", "assets", "networth", "goals", "predictions", "achievements", "frontpage"],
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
