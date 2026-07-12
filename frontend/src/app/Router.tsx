import { Routes, Route } from "react-router";
import { Toolbar } from "@mui/material";
import { ProtectedRoute } from "../auth/ProtectedRoute";
import { LoginPage } from "../features/auth-shell/LoginPage";
import { SignupPage } from "../features/auth-shell/SignupPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { AccountsPage } from "../features/accounts/AccountsPage";
import { CategoriesPage } from "../features/categories/CategoriesPage";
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
          path="/settings"
          element={<ProtectedRoute><SettingsPage /></ProtectedRoute>}
        />
        <Route
          path="/accounts"
          element={<ProtectedRoute><AccountsPage /></ProtectedRoute>}
        />
        <Route
          path="/categories"
          element={<ProtectedRoute><CategoriesPage /></ProtectedRoute>}
        />
      </Routes>
    </>
  );
}
