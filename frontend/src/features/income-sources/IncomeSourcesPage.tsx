import { useState } from "react";
import {
  Container, Typography, Box, Button, Snackbar, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, IconButton, Switch,
  Tooltip, Divider, TextField, FormControlLabel, CircularProgress,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import ArchiveIcon from "@mui/icons-material/Archive";
import UnarchiveIcon from "@mui/icons-material/Unarchive";
import AddIcon from "@mui/icons-material/Add";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import {
  useIncomeSourcesQuery,
  useCreateIncomeSource,
  useUpdateIncomeSource,
  useArchiveIncomeSource,
  useUnarchiveIncomeSource,
  type IncomeSource,
} from "../../lib/api/useIncomeSources";
import { Masthead, LedgerTable, type LedgerEntry } from "../../components/almanac";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

type IncomeSourceFormValues = {
  name: string;
};

type SnackbarKind = "saved" | "saveError" | "archived" | "restored";
type SnackbarState = { open: boolean; kind: SnackbarKind; sourceId?: number };

// INCOME-01 management screen -- the structural twin of Accounts (minus currency/balance):
// a single-column extended LedgerTable of FIGURE-ABSENT name-only rows (UI-SPEC §7, D-01).
// D-05: archive is the ONLY removal path; no delete mutation or delete affordance exists
// anywhere in this file (Pitfall 5 -- the no-delete test must stay green). No count-up.
export function IncomeSourcesPage() {
  const { t } = useTranslation(["transactions", "accounts", "common"]);
  const { data: sources = [], isLoading, isError } = useIncomeSourcesQuery();
  const createSource = useCreateIncomeSource();
  const updateSource = useUpdateIncomeSource();
  const archiveSource = useArchiveIncomeSource();
  const unarchiveSource = useUnarchiveIncomeSource();
  const dialogProps = useResponsiveDialogProps();

  const [showArchived, setShowArchived] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<IncomeSource | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, kind: "saved" });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty },
  } = useForm<IncomeSourceFormValues>({ defaultValues: { name: "" } });

  const isEditMode = editingSource !== null;
  const watchedName = watch("name");
  const canSubmitCreate = watchedName.trim().length > 0;

  const openCreateDialog = () => {
    setEditingSource(null);
    reset({ name: "" });
    setDialogOpen(true);
  };

  const openEditDialog = (source: IncomeSource) => {
    setEditingSource(source);
    reset({ name: source.name });
    setDialogOpen(true);
  };

  const closeDialog = () => setDialogOpen(false);

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (isEditMode && editingSource) {
        await updateSource.mutateAsync({ id: editingSource.id, name: values.name });
      } else {
        await createSource.mutateAsync({ name: values.name });
      }
      setDialogOpen(false);
      setSnackbar({ open: true, kind: "saved" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  });

  const handleArchive = async (id: number) => {
    try {
      await archiveSource.mutateAsync(id);
      setSnackbar({ open: true, kind: "archived", sourceId: id });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const handleUnarchive = async (id: number) => {
    try {
      await unarchiveSource.mutateAsync(id);
      setSnackbar({ open: true, kind: "restored" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const handleUndo = async () => {
    const sourceId = snackbar.sourceId;
    setSnackbar((s) => ({ ...s, open: false }));
    if (sourceId == null) return;
    try {
      await unarchiveSource.mutateAsync(sourceId);
      setSnackbar({ open: true, kind: "restored" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  };

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const byName = (a: IncomeSource, b: IncomeSource) => a.name.localeCompare(b.name);
  const activeSources = sources.filter((s) => !s.is_archived).sort(byName);
  const archivedSources = sources.filter((s) => s.is_archived).sort(byName);

  // Every income source = a FIGURE-ABSENT extended LedgerEntry: a name-only label (no
  // figure/currency → the primitive renders no money cell, D-01 capability #1), an
  // `archived` chip meta + per-row opacity dimming for archived rows, and Edit +
  // Archive|Unarchive (44×44) at the logical end. Archive/unarchive (reversible) is the
  // ONLY removal path -- no hard delete is introduced (Pitfall 5).
  const buildRows = (list: IncomeSource[]): LedgerEntry[] =>
    list.map((source) => ({
      label: source.name, // figure/currency OMITTED → no money cell
      meta: source.is_archived ? (
        <Chip label={t("accounts:archivedChip")} size="small" />
      ) : undefined,
      sx: source.is_archived ? { opacity: 0.6 } : undefined,
      actions: (
        <>
          <Tooltip title={t("transactions:editTooltip")}>
            <IconButton
              aria-label={t("transactions:editTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => openEditDialog(source)}
            >
              <EditIcon />
            </IconButton>
          </Tooltip>
          {source.is_archived ? (
            <Tooltip title={t("accounts:unarchiveTooltip")}>
              <IconButton
                aria-label={t("accounts:unarchiveTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleUnarchive(source.id)}
              >
                <UnarchiveIcon />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title={t("accounts:archiveTooltip")}>
              <IconButton
                aria-label={t("accounts:archiveTooltip")}
                sx={{ width: 44, height: 44 }}
                onClick={() => handleArchive(source.id)}
              >
                <ArchiveIcon />
              </IconButton>
            </Tooltip>
          )}
        </>
      ),
    }));

  // Single-column, figure-absent table (name only) -- no `align: "end"` figure column.
  const columns = [{ label: t("transactions:incomeSourceColName") }];

  const dialog = (
    <Dialog open={dialogOpen} onClose={closeDialog} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>
        {isEditMode ? t("transactions:editIncomeSourceTitle") : t("transactions:addIncomeSourceCta")}
      </DialogTitle>
      <DialogContent>
        <Controller
          name="name"
          control={control}
          rules={{ required: true }}
          render={({ field }) => (
            <TextField {...field} label={t("transactions:nameLabel")} fullWidth margin="normal" required />
          )}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog}>{t("accounts:cancelButton")}</Button>
        <Button
          variant="contained"
          onClick={onSubmit}
          disabled={isEditMode ? !isDirty : !canSubmitCreate}
        >
          {isEditMode ? t("transactions:saveChanges") : t("transactions:addIncomeSourceCta")}
        </Button>
      </DialogActions>
    </Dialog>
  );

  const snackbarMessage = (): string => {
    switch (snackbar.kind) {
      case "saved":
        return t("transactions:incomeSourceSaved");
      case "saveError":
        return t("transactions:incomeSourceSaveError");
      case "archived":
        return t("transactions:incomeSourceArchived");
      case "restored":
        return t("transactions:incomeSourceRestored");
    }
  };

  const feedback = (
    <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={closeSnackbar}>
      <Alert
        severity={snackbar.kind === "saveError" ? "error" : "success"}
        action={
          snackbar.kind === "archived" ? (
            <Button color="inherit" size="small" onClick={handleUndo}>
              {t("transactions:undoAction")}
            </Button>
          ) : undefined
        }
      >
        {snackbarMessage()}
      </Alert>
    </Snackbar>
  );

  if (isLoading) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("transactions:incomeSourcesLoadingLabel")} />
        </Box>
      </Container>
    );
  }

  if (isError) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ mt: 6 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      </Container>
    );
  }

  if (sources.length === 0) {
    return (
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <Typography variant="h4" gutterBottom>
            {t("transactions:incomeSourcesEmptyHeading")}
          </Typography>
          <Typography variant="body1" gutterBottom>
            {t("transactions:incomeSourcesEmptyBody")}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog} sx={{ mt: 2 }}>
            {t("transactions:addIncomeSourceCta")}
          </Button>
        </Box>
        {dialog}
        {feedback}
      </Container>
    );
  }

  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Masthead
        title={t("transactions:incomeSourcesPageHeading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("transactions:addIncomeSourceCta")}
          </Button>
        }
      />

      <Box sx={{ mt: 3 }}>
        <LedgerTable
          columns={columns}
          rows={buildRows(activeSources)}
          loading={isLoading}
          loadingLabel={t("transactions:incomeSourcesLoadingLabel")}
          emptyHeading={t("transactions:incomeSourcesEmptyHeading")}
          emptyBody={t("transactions:incomeSourcesEmptyBody")}
        />
      </Box>

      <FormControlLabel
        sx={{ mt: 2 }}
        control={<Switch checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />}
        label={t("transactions:showArchivedToggle")}
      />

      {showArchived && archivedSources.length > 0 && (
        <>
          <Divider sx={{ my: 2 }} />
          <LedgerTable columns={columns} rows={buildRows(archivedSources)} />
        </>
      )}

      {dialog}
      {feedback}
    </Container>
  );
}
