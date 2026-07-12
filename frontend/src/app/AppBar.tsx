import { useState } from "react";
import { AppBar as MuiAppBar, Toolbar, Typography, IconButton, Menu, MenuItem, Box } from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuthStore } from "../auth/authStore";
import { LanguageToggle } from "../features/locale/LanguageToggle";

export function AppBar() {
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
    <MuiAppBar position="fixed">
      <Toolbar>
        <Typography variant="h6" sx={{ flexGrow: 1 }}>{t("appName")}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <LanguageToggle />
          {status === "authenticated" && (
            <>
              <IconButton
                aria-label={t("settingsMenuLabel")}
                onClick={(e) => setAnchorEl(e.currentTarget)}
                sx={{ width: 44, height: 44 }}
              >
                <SettingsIcon />
              </IconButton>
              <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={() => setAnchorEl(null)}>
                <MenuItem onClick={() => { setAnchorEl(null); navigate("/settings"); }}>
                  {t("settingsMenuItem")}
                </MenuItem>
                <MenuItem onClick={handleSignOut}>{t("signOut")}</MenuItem>
              </Menu>
            </>
          )}
        </Box>
      </Toolbar>
    </MuiAppBar>
  );
}
