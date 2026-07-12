import { createTheme } from "@mui/material/styles";

export function createAppTheme(direction: "ltr" | "rtl") {
  return createTheme({
    direction,
    typography: {
      // Fontsource variable-font packages register as "<Name> Variable" in CSS,
      // not the bare family name (RESEARCH.md Pitfall D) -- verify visually via
      // devtools computed font-family if Persian glyphs ever look like the
      // Roboto/system fallback instead of Vazirmatn.
      fontFamily: '"Vazirmatn Variable", "Roboto", "Segoe UI", Arial, sans-serif',
    },
    palette: { primary: { main: "#1565C0" } },
  });
}
