import { Routes, Route } from "react-router";
import { Toolbar } from "@mui/material";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { LoginPage } from "../features/auth-shell/LoginPage";
import { SignupPage } from "../features/auth-shell/SignupPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { AccountsPage } from "../features/accounts/AccountsPage";
import { CategoriesPage } from "../features/categories/CategoriesPage";
import { TransactionsPage } from "../features/transactions/TransactionsPage";
import { IncomeSourcesPage } from "../features/income-sources/IncomeSourcesPage";
import { UpcomingDuePage } from "../features/dashboard/UpcomingDuePage";
import { ChequesPage } from "../features/cheques/ChequesPage";
import { RecurringPage } from "../features/recurring/RecurringPage";
import { AssetsPage } from "../features/assets/AssetsPage";
import { NetWorthPage } from "../features/networth/NetWorthPage";
import { GoalsPage } from "../features/goals/GoalsPage";
import { SpendForecastPage } from "../features/predictions/SpendForecastPage";
import { AchievementsPage } from "../features/achievements/AchievementsPage";
import { AppBar } from "./AppBar";

export function AppRouter() {
  return (
    <>
      <AppBar />
      <Toolbar /> {/* spacer beneath the fixed AppBar, per UI-SPEC's xl layout-gap token */}
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route
          path="/"
          element={<ProtectedRoute><UpcomingDuePage /></ProtectedRoute>}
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
        <Route
          path="/net-worth"
          element={<ProtectedRoute><NetWorthPage /></ProtectedRoute>}
        />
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
      </Routes>
    </>
  );
}
