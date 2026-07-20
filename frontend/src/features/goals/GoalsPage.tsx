import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Snackbar,
  Typography,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
// Icon export verified in the running container against @mui/icons-material before
// import (UI-SPEC Note #8): TrackChanges.js present. Non-directional glyph -- never
// mirrors under RTL.
import TrackChanges from "@mui/icons-material/TrackChanges";
import { useTranslation } from "react-i18next";
import { useGoalsQuery, useDeleteGoal, useCreateGoal, type Goal } from "../../lib/api/useGoals";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { addDecimals } from "../../lib/money/decimalMath";
import { type CurrencyCode } from "../../lib/money/formatMoney";
import { Masthead, StatFigure } from "../../components/almanac";
import { useGSAP, draw, stagger, prefersReducedMotion } from "../../motion";
import { GoalCard } from "./GoalCard";
import { AddEditGoalDialog } from "./AddEditGoalDialog";

// GoalsPage (GOAL-01/03, UI-SPEC §2) -- the create/edit + auto-derived-progress
// surface. Container + Display heading + "Add goal" CTA (space-between), four
// visually-distinct states via a `content` IIFE (loading / error / empty / populated),
// and a reversible-by-default delete: immediate delete + Undo Snackbar that re-creates
// the goal with its original target/deadline/links (§5). Neutral trash, NO confirm dialog.

type SnackbarState = {
  open: boolean;
  message: string;
  severity: "success" | "error" | "info";
  // Present only for the reversible delete -- carries the original goal so Undo can
  // re-create it exactly (trivially re-creatable, no downstream audit trail, §5).
  deletedGoal?: Goal;
};

export function GoalsPage() {
  const { t } = useTranslation(["goals", "cheques", "common"]);
  const theme = useTheme();
  const scope = useRef<HTMLDivElement>(null);
  // Call-time reduced-motion read (hard guard): drives the aggregate hero's count-up
  // suppression and mirrors the draw/stagger guards in the load sequence below.
  const reducedMotion = prefersReducedMotion();
  const { data: goals = [], isLoading, isError } = useGoalsQuery();
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;
  const deleteGoal = useDeleteGoal();
  const createGoal = useCreateGoal();

  // D-03 aggregate hero: total saved toward goals, folding each goal's `current` Decimal
  // string with the promoted addDecimals (BigInt-exact, NEVER Number() on money). A single
  // null current makes the sum indeterminate -> "" (the hero renders the neutral em-dash via
  // formatMoney), never a false 0 (the LedgerBand precedent).
  const totalSaved = ((): string => {
    let acc = "0";
    for (const g of goals) {
      if (g.progress.current == null) return "";
      acc = addDecimals(acc, g.progress.current);
    }
    return acc;
  })();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Goal | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    message: "",
    severity: "success",
  });

  const notify = (message: string, severity: SnackbarState["severity"] = "success") =>
    setSnackbar({ open: true, message, severity });
  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const openCreateDialog = () => {
    setEditTarget(null);
    setDialogOpen(true);
  };
  const openEditDialog = (goal: Goal) => {
    setEditTarget(goal);
    setDialogOpen(true);
  };
  const closeDialog = () => setDialogOpen(false);

  const handleDelete = async (goal: Goal) => {
    try {
      await deleteGoal.mutateAsync(goal.id);
      // Reversible-by-default: info Snackbar + accent Undo (§5).
      setSnackbar({
        open: true,
        message: t("goals:deleted"),
        severity: "info",
        deletedGoal: goal,
      });
    } catch {
      notify(t("goals:deleteError"), "error");
    }
  };

  const handleUndoDelete = async () => {
    const goal = snackbar.deletedGoal;
    setSnackbar((s) => ({ ...s, open: false }));
    if (!goal) return;
    try {
      // Re-create from the captured target/deadline/links (§5). try/catch -> generic
      // error on failure.
      await createGoal.mutateAsync({
        name: goal.name,
        target: goal.target,
        currency: goal.currency,
        deadline: goal.deadline,
        accounts: goal.accounts,
        assets: goal.assets,
      });
    } catch {
      notify(t("goals:deleteError"), "error");
    }
  };

  // The ONE orchestrated load sequence: the Masthead self-draws its gold rule; here the
  // quest cards stagger in and each progress bar draws from the logical start. Every helper
  // self-guards reduced-motion (snaps to the final static state) at call time.
  useGSAP(
    () => {
      stagger(".goal-card");
      draw(".goal-bar", { direction: theme.direction });
    },
    { scope, dependencies: [theme.direction, goals.length] },
  );

  const content = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("goals:loading")} />
        </Box>
      );
    }
    if (isError) {
      return (
        <Box sx={{ mt: 4 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      );
    }
    if (goals.length === 0) {
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <TrackChanges sx={{ fontSize: 48, color: "text.secondary" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("goals:empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
            {t("goals:empty.body")}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("goals:add")}
          </Button>
        </Box>
      );
    }
    return (
      <Box sx={{ mt: 2 }}>
        {/* D-03 aggregate hero: the screen's ONE count-up -- a single money figure (total
            saved toward goals). countUp is on only for a real figure with motion allowed;
            reduced motion renders the exact formatMoney value immediately. NEUTRAL (a total
            is not income -> never gold). */}
        <Box sx={{ mb: 3 }}>
          <StatFigure
            label={t("goals:totalSaved")}
            value={totalSaved}
            currency={defaultCurrency}
            countUp={totalSaved !== "" && !reducedMotion}
            emphasis="neutral"
          />
        </Box>
        {goals.map((goal) => (
          <GoalCard key={goal.id} goal={goal} onEdit={openEditDialog} onDelete={handleDelete} />
        ))}
      </Box>
    );
  })();

  return (
    <Container ref={scope} maxWidth="md" sx={{ py: 4 }}>
      {/* Compact almanac heading: the serif Masthead title with the primary "Add goal"
          (turq contained) in the action slot -- self-runs its gold-rule draw sweep. */}
      <Masthead
        title={t("goals:heading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("goals:add")}
          </Button>
        }
      />

      {content}

      <AddEditGoalDialog
        open={dialogOpen}
        onClose={closeDialog}
        goal={editTarget}
        onSaved={() => notify(t("goals:saved"))}
        onError={() => notify(t("goals:saveError"), "error")}
      />

      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert
          severity={snackbar.severity}
          action={
            snackbar.deletedGoal ? (
              <Button color="inherit" size="small" onClick={handleUndoDelete}>
                {t("cheques:undo")}
              </Button>
            ) : undefined
          }
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
