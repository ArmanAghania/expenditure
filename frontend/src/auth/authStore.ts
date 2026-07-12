import { create } from "zustand";

type AuthState = {
  accessToken: string | null;
  status: "checking" | "authenticated" | "unauthenticated";
  setAuthenticated: (token: string) => void;
  setUnauthenticated: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  status: "checking",
  setAuthenticated: (token) => set({ accessToken: token, status: "authenticated" }),
  setUnauthenticated: () => set({ accessToken: null, status: "unauthenticated" }),
}));
