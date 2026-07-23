import { lazy, Suspense, useState } from "react";
import { Routes, Route, Navigate } from "react-router";
import { Toolbar, Box } from "@mui/material";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { useAuthStore } from "../auth/authStore";
import { LoginPage } from "../features/auth-shell/LoginPage";
import { SignupPage } from "../features/auth-shell/SignupPage";
import { VerifyEmailPage } from "../features/auth-shell/VerifyEmailPage";
import { NotFoundPage } from "../components/NotFoundPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { AccountsPage } from "../features/accounts/AccountsPage";
import { CategoriesPage } from "../features/categories/CategoriesPage";
import { TransactionsPage } from "../features/transactions/TransactionsPage";
import { IncomeSourcesPage } from "../features/income-sources/IncomeSourcesPage";
// D-02: `/` now renders the merged almanac FrontPage. The former landing (UpcomingDuePage) and
// the net-worth screen (NetWorthPage) are recomposed BY the front page's sections; their source
// files remain in the tree (still covered by their own tests + reused pieces), but they are no
// longer route targets, so their imports are dropped here to keep tsc's no-unused-locals clean.
import { FrontPage } from "../features/frontpage/FrontPage";
import { ChequesPage } from "../features/cheques/ChequesPage";
import { RecurringPage } from "../features/recurring/RecurringPage";
import { AssetsPage } from "../features/assets/AssetsPage";
import { GoalsPage } from "../features/goals/GoalsPage";
import { SpendForecastPage } from "../features/predictions/SpendForecastPage";
import { AchievementsPage } from "../features/achievements/AchievementsPage";
import { AppBar } from "./AppBar";
import { NavRail } from "./NavRail";

// DEV-only specimen gallery (D-07 / UITH-03). `import.meta.env.DEV` is statically replaced
// with `false` in the production build, so Vite drops this branch AND the lazy dynamic import
// entirely — the AlmanacGallery chunk never ships to prod (verified by a dist bundle grep;
// threat T-13-12). The app's FIRST lazy()/<Suspense> usage. Not ProtectedRoute-wrapped by
// design: it is a dev specimen with no auth surface.
const AlmanacGallery = import.meta.env.DEV
  ? lazy(() => import("../dev/almanac/AlmanacGallery"))
  : null;

export function AppRouter() {
  // Shared mobile-drawer state: the AppBar hamburger opens it, the NavRail temporary drawer
  // consumes it (D-01). The permanent rail (≥md) ignores it.
  const [mobileOpen, setMobileOpen] = useState(false);
  const status = useAuthStore((s) => s.status);

  return (
    <>
      <AppBar onMenuClick={() => setMobileOpen(true)} />
      {/* Rail + content shell. The rail mounts only when authenticated; public/unauth pages
          (login/signup/verify/404) render full-width with no rail. */}
      <Box sx={{ display: "flex" }}>
        {status === "authenticated" && (
          <NavRail mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
        )}
        <Box component="main" sx={{ flexGrow: 1, minWidth: 0 }}>
          <Toolbar /> {/* spacer beneath the fixed AppBar, per UI-SPEC's xl layout-gap token */}
          <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        {/* Public verify-email landing — NOT ProtectedRoute-wrapped (like /login). Closes the
            gap where the backend emails {FRONTEND_URL}/verify-email/{key} but no route existed. */}
        <Route path="/verify-email/:key" element={<VerifyEmailPage />} />
        <Route
          path="/"
          element={<ProtectedRoute><FrontPage /></ProtectedRoute>}
        />
        <Route
          path="/cheques"
          element={<ProtectedRoute><ChequesPage /></ProtectedRoute>}
        />
        <Route
          path="/recurring"
          element={<ProtectedRoute><RecurringPage /></ProtectedRoute>}
        />
        <Route
          path="/settings"
          element={<ProtectedRoute><SettingsPage /></ProtectedRoute>}
        />
        <Route
          path="/accounts"
          element={<ProtectedRoute><AccountsPage /></ProtectedRoute>}
        />
        <Route
          path="/assets"
          element={<ProtectedRoute><AssetsPage /></ProtectedRoute>}
        />
        {/* D-02: consolidate the net-worth route into the front page. `replace` avoids a
            back-button trap for existing `/net-worth` bookmarks/links (T-15-17). */}
        <Route path="/net-worth" element={<Navigate to="/" replace />} />
        <Route
          path="/goals"
          element={<ProtectedRoute><GoalsPage /></ProtectedRoute>}
        />
        <Route
          path="/spend-forecast"
          element={<ProtectedRoute><SpendForecastPage /></ProtectedRoute>}
        />
        {/* /achievements is ProtectedRoute-gated like /goals, but NOT opt-out-gated:
            a direct URL while opted out renders the neutral opted-out notice (12-08). */}
        <Route
          path="/achievements"
          element={<ProtectedRoute><AchievementsPage /></ProtectedRoute>}
        />
        <Route
          path="/categories"
          element={<ProtectedRoute><CategoriesPage /></ProtectedRoute>}
        />
        <Route
          path="/transactions"
          element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>}
        />
        <Route
          path="/income-sources"
          element={<ProtectedRoute><IncomeSourcesPage /></ProtectedRoute>}
        />
        {import.meta.env.DEV && AlmanacGallery && (
          <Route
            path="/dev/almanac"
            element={
              <Suspense fallback={null}>
                <AlmanacGallery />
              </Suspense>
            }
          />
        )}
        {/* Catch-all 404 — MUST be LAST so real routes resolve first (Pitfall 9 / T-18-14). */}
        <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Box>
      </Box>
    </>
  );
}
