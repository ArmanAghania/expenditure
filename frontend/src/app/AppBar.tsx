import { useState } from "react";
import { AppBar as MuiAppBar, Toolbar, Typography, IconButton, Menu, MenuItem, ListItemIcon, Divider, Box } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
// Icon exports verified in the running container against @mui/icons-material 9.2.0 before
// import (project idiom / UI-SPEC Note #8): AccountCircle, Settings, Logout present.
import AccountCircle from "@mui/icons-material/AccountCircle";
import SettingsIcon from "@mui/icons-material/Settings";
import Logout from "@mui/icons-material/Logout";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuthStore } from "../auth/authStore";
import { LanguageToggle } from "../features/locale/LanguageToggle";
import { NotificationBell } from "../features/notifications/NotificationBell";

/**
 * AppBar (UISC-04 / D-01) — slimmed to GLOBAL CHROME only. Primary destination navigation now
 * lives in the NavRail (permanent rail ≥md / hamburger drawer <md); the AppBar keeps the
 * wordmark, LanguageToggle, NotificationBell, and an account menu holding ONLY Settings +
 * Sign out. On mobile (<md) a hamburger IconButton at the logical start opens the rail drawer
 * via `onMenuClick`. The authenticated-chrome cluster (hamburger + bell + account) is gated on
 * `status === "authenticated"`; LanguageToggle is always visible. Flex + the RTL plugin mirror
 * the layout automatically — no hardcoded positions.
 */
export function AppBar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { t } = useTranslation("common");
  const status = useAuthStore((s) => s.status);
  const setUnauthenticated = useAuthStore((s) => s.setUnauthenticated);
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleSignOut = () => {
    setAnchorEl(null);
    setUnauthenticated();
    navigate("/login");
  };

  return (
    <MuiAppBar
      position="fixed"
      // color="default" so MUI does NOT paint the bar with primary.main — in LIGHT mode a
      // color="primary" AppBar renders as a solid turquoise slab (turq is the interactive
      // accent, never chrome). We paint it as the almanac paper surface with ink text in BOTH
      // modes instead (dark: dark panel; light: ivory), keeping gold/turq reserved.
      color="default"
      sx={{
        // The global MuiPaper hairline puts a 1px border on ALL sides of this Paper-based bar,
        // making it 2px taller than the <Toolbar/> spacer beneath the fixed AppBar — so 2px of
        // page content hid under the bar. Drop the inherited borders and draw the bottom
        // separation as a box-shadow hairline (no layout height) so bar height == spacer height.
        border: 0,
        boxShadow: (theme) => `0 1px 0 ${theme.palette.leaf.main}`,
        backgroundColor: (theme) => theme.palette.background.paper,
        color: (theme) => theme.palette.text.primary,
        backgroundImage: "none",
      }}
    >
      <Toolbar>
        {status === "authenticated" && (
          // Mobile hamburger at the logical START — opens the NavRail temporary drawer. Hidden
          // at ≥md where the permanent rail is always visible.
          <IconButton
            aria-label={t("openNavDrawer")}
            onClick={() => onMenuClick?.()}
            edge="start"
            sx={{ width: 44, height: 44, mr: 1, display: { xs: "inline-flex", md: "none" } }}
          >
            <MenuIcon />
          </IconButton>
        )}
        {/* App wordmark / identity mark (serif sectionHeading), rendered as a div so it does
            not inject a competing page heading into the chrome. */}
        <Typography variant="sectionHeading" component="div" sx={{ flexGrow: 1 }}>
          {t("appName")}
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LanguageToggle />
          {status === "authenticated" && (
            <>
              {/* Bell FIRST inside the authenticated fragment -> final DOM order
                  LanguageToggle -> bell -> account; flex + the RTL plugin mirror
                  the visual order automatically (UI-SPEC §RTL). */}
              <NotificationBell />
              <IconButton
                aria-label={t("settingsMenuLabel")}
                onClick={(e) => setAnchorEl(e.currentTarget)}
                sx={{ width: 44, height: 44 }}
              >
                <AccountCircle />
              </IconButton>
              {/* Account menu = config + session only. Destinations moved to the rail. */}
              <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/settings"); }}>
                  <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
                  {t("settingsMenuItem")}
                </MenuItem>
                <Divider />
                <MenuItem onClick={handleSignOut}>
                  <ListItemIcon><Logout fontSize="small" /></ListItemIcon>
                  {t("signOut")}
                </MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Toolbar>
    </MuiAppBar>
  );
}
