import type { ReactNode } from "react";
import {
  Box,
  Drawer,
  Toolbar,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  useMediaQuery,
} from "@mui/material";
// Icon exports verified in the running container against @mui/icons-material 9.2.0
// before import (project idiom / UI-SPEC Note #8): Dashboard, ReceiptLong, RequestQuote,
// EventRepeat, AccountBalance, Savings, Category, Source, TrackChanges, Insights,
// EmojiEvents all present. All are non-directional glyphs — they never mirror under RTL;
// each sits at the logical start of its label.
import Dashboard from "@mui/icons-material/Dashboard";
import ReceiptLong from "@mui/icons-material/ReceiptLong";
import RequestQuote from "@mui/icons-material/RequestQuote";
import EventRepeat from "@mui/icons-material/EventRepeat";
import AccountBalance from "@mui/icons-material/AccountBalance";
import Savings from "@mui/icons-material/Savings";
import Category from "@mui/icons-material/Category";
import Source from "@mui/icons-material/Source";
import TrackChanges from "@mui/icons-material/TrackChanges";
import Insights from "@mui/icons-material/Insights";
import EmojiEvents from "@mui/icons-material/EmojiEvents";
import { useTranslation } from "react-i18next";
import { useNavigate, useLocation } from "react-router";
import { useUserSettingsQuery } from "../lib/api/useUserSettings";

// Fixed rail width (240px expanded, per 18-UI-SPEC §Spacing "Layout dimensions"). A chrome
// geometry constant, not a spacing token.
const RAIL_W = 240;

type Destination = {
  to: string;
  icon: ReactNode;
  // i18n key (with explicit namespace prefix, matching the AppBar destination idiom). REUSE
  // existing keys only — never invent destination labels.
  labelKey: string;
};

// Destination list — order/route/icon/i18n per 18-UI-SPEC §Navigation Shell Contract.
// Grouped Overview / Ledger / Forward-looking; the Achievements row (forward-looking) is the
// ONE conditional entry, appended only when the gamification opt-out is ON.
const OVERVIEW: Destination[] = [
  { to: "/", icon: <Dashboard />, labelKey: "common:dashboardMenuItem" },
];

const LEDGER: Destination[] = [
  { to: "/transactions", icon: <ReceiptLong />, labelKey: "common:transactionsMenuItem" },
  { to: "/cheques", icon: <RequestQuote />, labelKey: "common:chequesMenuItem" },
  { to: "/recurring", icon: <EventRepeat />, labelKey: "common:recurringMenuItem" },
  { to: "/accounts", icon: <AccountBalance />, labelKey: "common:accountsMenuItem" },
  { to: "/assets", icon: <Savings />, labelKey: "assets:nav" },
  { to: "/categories", icon: <Category />, labelKey: "common:categoriesMenuItem" },
  { to: "/income-sources", icon: <Source />, labelKey: "common:incomeSourcesMenuItem" },
];

const FORWARD_BASE: Destination[] = [
  { to: "/goals", icon: <TrackChanges />, labelKey: "goals:nav" },
  { to: "/spend-forecast", icon: <Insights />, labelKey: "predictions:nav" },
];

// Rendered ONLY when gamification_enabled === true (D-05 opt-out); every other row is
// unconditional.
const ACHIEVEMENTS: Destination = {
  to: "/achievements",
  icon: <EmojiEvents />,
  labelKey: "achievements:nav",
};

function NavRow({ dest, onNavigate }: { dest: Destination; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Path-prefix active match. The Dashboard row (to === "/") lights only on an exact match
  // so it never stays lit across the rest of the app.
  const active = pathname === dest.to || (dest.to !== "/" && pathname.startsWith(dest.to));

  return (
    <ListItemButton
      selected={active}
      aria-current={active ? "page" : undefined}
      onClick={() => {
        navigate(dest.to);
        onNavigate?.();
      }}
      sx={{
        minHeight: 44, // 44×44 touch target (a11y priority-2, carried verbatim)
        // Illuminated-manuscript margin: a gold logical-start indicator bar on the active
        // row. borderInlineStart is the RTL-safe logical prop — never a physical-side border.
        borderInlineStart: "3px solid",
        borderInlineStartColor: active ? "gold.main" : "transparent",
        bgcolor: active ? "action.selected" : "transparent",
        "& .MuiListItemIcon-root": {
          color: active ? "gold.main" : "text.secondary",
          minWidth: 40,
        },
        "& .MuiListItemText-primary": {
          fontWeight: active ? 600 : 400,
          color: active ? "text.primary" : "text.secondary",
        },
      }}
    >
      <ListItemIcon>{dest.icon}</ListItemIcon>
      <ListItemText primary={t(dest.labelKey)} />
    </ListItemButton>
  );
}

function NavList({
  gamificationEnabled,
  onNavigate,
}: {
  gamificationEnabled: boolean;
  onNavigate?: () => void;
}) {
  const forward = gamificationEnabled ? [...FORWARD_BASE, ACHIEVEMENTS] : FORWARD_BASE;
  const groups = [OVERVIEW, LEDGER, forward];

  return (
    <List>
      {groups.map((group, gi) => (
        <Box key={gi}>
          {/* Leaf hairline dividers between the three groups for rhythm (no eyebrows). */}
          {gi > 0 && <Divider sx={{ borderColor: "leaf.main" }} />}
          {group.map((dest) => (
            <NavRow key={dest.to} dest={dest} onNavigate={onNavigate} />
          ))}
        </Box>
      ))}
    </List>
  );
}

/**
 * NavRail (UISC-04 / D-01) — the persistent primary-navigation shell that replaces the old
 * dropdown Menu-in-AppBar. Renders TWO Drawers sharing one destination list:
 *   • a permanent rail at ≥ md (900px), pinned to the logical start;
 *   • a temporary hamburger drawer below md, opened by the AppBar hamburger.
 * The current route is "lit" (gold logical-start bar + aria-current="page"); the Achievements
 * row is gamification-gated. RTL-anchored via theme.direction — never hardcoded left/right.
 */
export function NavRail({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const { data: settings } = useUserSettingsQuery();
  const gamificationEnabled = settings?.gamification_enabled === true;
  // Rail sits at the logical start (left in LTR, right in RTL). We run stylis-plugin-rtl
  // (rtlCache), which already mirrors physical CSS in RTL — so a FIXED physical anchor of
  // "left" is flipped to the right by the plugin under RTL. Do NOT also flip via
  // theme.direction: that double-flips against the plugin, landing the fixed drawer paper on
  // the wrong side (left in RTL) while the flex-reserved rail space stays at the logical
  // start (right) — so page content ran underneath the rail. One flip only, from the plugin.
  const anchor = "left" as const;
  // Reduced-motion → final state on the drawer slide (no animated transition).
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  return (
    <Box
      component="nav"
      aria-label={t("primaryNavLabel")}
      sx={{ width: { md: RAIL_W }, flexShrink: { md: 0 } }}
    >
      {/* Mobile: temporary hamburger drawer (<md). */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onClose}
        anchor={anchor}
        ModalProps={{ keepMounted: true }}
        transitionDuration={reduceMotion ? 0 : undefined}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": { width: RAIL_W, boxSizing: "border-box" },
        }}
      >
        <NavList gamificationEnabled={gamificationEnabled} onNavigate={onClose} />
      </Drawer>
      {/* Desktop: permanent rail (≥md). */}
      <Drawer
        variant="permanent"
        open
        anchor={anchor}
        sx={{
          display: { xs: "none", md: "block" },
          "& .MuiDrawer-paper": { width: RAIL_W, boxSizing: "border-box" },
        }}
      >
        <Toolbar /> {/* spacer so the rail starts below the fixed AppBar */}
        <NavList gamificationEnabled={gamificationEnabled} />
      </Drawer>
    </Box>
  );
}
