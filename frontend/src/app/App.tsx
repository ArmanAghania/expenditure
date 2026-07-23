import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "../features/locale/LocaleProvider";
import { LocaleSync } from "../features/locale/LocaleSync";
import { ThemeModeProvider } from "../features/theme/ThemeModeProvider";
import { AuthProvider } from "../auth/AuthProvider";
import { AppRouter } from "./Router";

const queryClient = new QueryClient();

export function App() {
  return (
    <ThemeModeProvider>
      <LocaleProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <LocaleSync />
              <AppRouter />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </LocaleProvider>
    </ThemeModeProvider>
  );
}
