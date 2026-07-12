import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useAuthStore } from "./authStore";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  if (status === "checking") return null; // never redirect before the refresh attempt resolves
  if (status === "unauthenticated") return <Navigate to="/login" replace />;
  return <>{children}</>;
}
