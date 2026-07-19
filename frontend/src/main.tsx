import "./i18n"; // must initialize before the first render that calls useTranslation()
import "@fontsource-variable/vazirmatn"; // MISSING TODAY — theme names "Vazirmatn Variable" but nothing injected its @font-face (Persian fell back to system)
import "@fontsource/playfair-display/400.css"; // serif display face — inject @font-face before first render
import "@fontsource/playfair-display/600.css";
import "@fontsource/jetbrains-mono/400.css"; // tabular mono figures — inject @font-face before first render
import "@fontsource/jetbrains-mono/600.css";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
