import createCache from "@emotion/cache";
import { prefixer } from "stylis";
import rtlPlugin from "@mui/stylis-plugin-rtl";

export const createLtrCache = () =>
  createCache({ key: "mui", stylisPlugins: [prefixer] });

export const createRtlCache = () =>
  createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] });
