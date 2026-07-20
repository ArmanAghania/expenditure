import { useState } from "react";
import { AppBar as MuiAppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Divider, Box } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import SavingsIcon from "@mui/icons-material/Savings";
import AccountBalanceWallet from "@mui/icons-material/AccountBalanceWallet";
import TrackChanges from "@mui/icons-material/TrackChanges";
import Insights from "@mui/icons-material/Insights";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): EmojiEvents.js present. Non-directional glyph -- never
// mirrors under RTL; sits at the logical start of its label like the Assets/Goals items.
import EmojiEvents from "@mui/icons-material/EmojiEvents";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useUserSettingsQuery } from "../lib/api/useUserSettings";
import { useAuthStore } from "../auth/authStore";
import { LanguageToggle } from "../features/locale/LanguageToggle";
import { NotificationBell } from "../features/notifications/NotificationBell";

export function AppBar() {
  const { t } = useTranslation("common");
  const status = useAuthStore((s) => s.status);
  const setUnauthenticated = useAuthStore((s) => s.setUnauthenticated);
  const navigate = useNavigate();
  // The gamification opt-out (D-05): when it is OFF (`gamification_enabled === false`)
  // the Achievements nav item is HIDDEN. This is the first conditionally-rendered nav
  // item; every inherited item is unconditional.
  const { data: settings } = useUserSettingsQuery();
  const gamificationEnabled = settings?.gamification_enabled === true;
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleSignOut = () => {
    setAnchorEl(null);
    setUnauthenticated();
    navigate("/login");
  };

  return (
    <MuiAppBar position="fixed">
      <Toolbar>
        <Typography variant="h6" sx={{ flexGrow: 1 }}>{t("appName")}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LanguageToggle />
          {status === "authenticated" && (
            <>
              {/* Bell FIRST inside the authenticated fragment -> final DOM order
                  LanguageToggle -> bell -> hamburger; flex + the RTL plugin
                  mirror the visual order automatically (UI-SPEC §RTL). */}
              <NotificationBell />
              <IconButton
                aria-label={t("settingsMenuLabel")}
                onClick={(e) => setAnchorEl(e.currentTarget)}
                sx={{ width: 44, height: 44 }}
              >
                <MenuIcon />
              </IconButton>
              <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/"); }}>
                  {t("dashboardMenuItem")}
                </MenuItem>
                {/* D-02a: the net-worth payoff is now merged into the front page at "/", so this
                    item is redundant with Dashboard. Repointed to "/" (it would redirect anyway via
                    Router's /net-worth → / Navigate) to keep nav coherent WITHOUT re-skinning the
                    AppBar chrome. TODO(Phase 18): remove this redundant nav item — Net worth merged
                    into the front page at "/" (chrome/nav restyle is UISC/Phase-18 scope). */}
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/"); }}>
                  <AccountBalanceWallet fontSize="small" sx={{ mr: 1 }} />
                  {t("networth:nav")}
                </MenuItem>
                {/* Goals then Spend forecast sit immediately after Net worth -- the
                    forward-looking financial screens, per 11-UI-SPEC §1. */}
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/goals"); }}>
                  <TrackChanges fontSize="small" sx={{ mr: 1 }} />
                  {t("goals:nav")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/spend-forecast"); }}>
                  <Insights fontSize="small" sx={{ mr: 1 }} />
                  {t("predictions:nav")}
                </MenuItem>
                {/* Achievements sits immediately after Spend forecast, closing the
                    forward-looking/overview cluster (12-UI-SPEC §1). Rendered ONLY when
                    the gamification opt-out is ON (D-05); hidden when OFF. */}
                {gamificationEnabled && (
                  <MenuItem onClick={() => { setAnchorEl(null); navigate("/achievements"); }}>
                    <EmojiEvents fontSize="small" sx={{ mr: 1 }} />
                    {t("achievements:nav")}
                  </MenuItem>
                )}
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/transactions"); }}>
                  {t("transactionsMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/cheques"); }}>
                  {t("chequesMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/recurring"); }}>
                  {t("recurringMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/accounts"); }}>
                  {t("accountsMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/assets"); }}>
                  <SavingsIcon fontSize="small" sx={{ mr: 1 }} />
                  {t("assets:nav")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/categories"); }}>
                  {t("categoriesMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/income-sources"); }}>
                  {t("incomeSourcesMenuItem")}
                </MenuItem>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/settings"); }}>
                  {t("settingsMenuItem")}
                </MenuItem>
                <Divider />
                <MenuItem onClick={handleSignOut}>{t("signOut")}</MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Toolbar>
    </MuiAppBar>
  );
}
