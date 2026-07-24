import { useState } from "react";
import {
  Container, Typography, Box, Button, Snackbar, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton,
  Tooltip, TextField, CircularProgress,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import { useTranslation } from "react-i18next";
import { useForm, Controller } from "react-hook-form";
import {
  useCategoriesQuery,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
  type Category,
  type CategoryType,
} from "../../lib/api/useCategories";
import type { ApiMutationError } from "../../lib/api/client";
import {
  Masthead,
  LedgerTable,
  DestructiveConfirmDialog,
  type LedgerEntry,
} from "../../components/almanac";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

type CategoryFormValues = {
  name: string;
};

type DialogState = {
  open: boolean;
  type: CategoryType;
  editing: Category | null;
};

type SnackbarKind = "saved" | "saveError" | "deleted" | "deleteError" | "deleteInUse";
type SnackbarState = { open: boolean; kind: SnackbarKind };

type DeleteDialogState = {
  open: boolean;
  category: Category | null;
};

export function CategoriesPage() {
  const { t } = useTranslation(["categories", "common"]);
  const {
    data: expenseCategories = [],
    isLoading: expenseLoading,
    isError: expenseError,
  } = useCategoriesQuery("expense");
  const {
    data: incomeCategories = [],
    isLoading: incomeLoading,
    isError: incomeError,
  } = useCategoriesQuery("income");
  const isLoading = expenseLoading || incomeLoading;
  const isError = expenseError || incomeError;
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const dialogProps = useResponsiveDialogProps();

  const [dialogState, setDialogState] = useState<DialogState>({
    open: false,
    type: "expense",
    editing: null,
  });
  const [deleteDialogState, setDeleteDialogState] = useState<DeleteDialogState>({
    open: false,
    category: null,
  });
  const [snackbar, setSnackbar] = useState<SnackbarState>({ open: false, kind: "saved" });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty },
  } = useForm<CategoryFormValues>({ defaultValues: { name: "" } });

  const isEditMode = dialogState.editing !== null;
  const watchedName = watch("name");
  const canSubmitCreate = watchedName.trim().length > 0;

  const openCreateDialog = (type: CategoryType) => {
    setDialogState({ open: true, type, editing: null });
    reset({ name: "" });
  };

  const openEditDialog = (category: Category) => {
    setDialogState({ open: true, type: category.category_type, editing: category });
    reset({ name: category.name });
  };

  const closeDialog = () => setDialogState((s) => ({ ...s, open: false }));

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (dialogState.editing) {
        await updateCategory.mutateAsync({ id: dialogState.editing.id, name: values.name });
      } else {
        await createCategory.mutateAsync({ name: values.name, category_type: dialogState.type });
      }
      closeDialog();
      setSnackbar({ open: true, kind: "saved" });
    } catch {
      setSnackbar({ open: true, kind: "saveError" });
    }
  });

  const openDeleteDialog = (category: Category) => setDeleteDialogState({ open: true, category });

  const closeDeleteDialog = () => setDeleteDialogState((s) => ({ ...s, open: false }));

  const handleConfirmDelete = async () => {
    const category = deleteDialogState.category;
    if (!category) return;
    try {
      await deleteCategory.mutateAsync(category.id);
      closeDeleteDialog();
      setSnackbar({ open: true, kind: "deleted" });
    } catch (err) {
      closeDeleteDialog();
      // Pitfall 1 / UI-SPEC §4: an in-use category is PROTECTed by ledger
      // rows -- the 409 gets its own explanatory copy (retrying won't help),
      // any other failure keeps the generic delete error. We branch on the
      // status code only; the response body is never rendered.
      const status = (err as ApiMutationError).status;
      setSnackbar({ open: true, kind: status === 409 ? "deleteInUse" : "deleteError" });
    }
  };

  const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);
  const sortedExpense = [...expenseCategories].sort(byName);
  const sortedIncome = [...incomeCategories].sort(byName);

  const dialogTitle = () => {
    if (isEditMode) return t("categories:editDialogTitle");
    return dialogState.type === "expense"
      ? t("categories:addExpenseDialogTitle")
      : t("categories:addIncomeDialogTitle");
  };

  // Each category row is a FIGURE-ABSENT LedgerEntry (capability #1, D-01): a name-only
  // label with NO money cell (figure/currency are OMITTED, never passed as "") plus the
  // logical-end Edit + garnet Delete actions. The two-column band already encodes the
  // category type, so no redundant per-row type-tag meta is rendered.
  const buildRows = (categories: Category[]): LedgerEntry[] =>
    categories.map((category) => ({
      label: category.name,
      actions: (
        <>
          <Tooltip title={t("categories:editTooltip")}>
            <IconButton
              aria-label={t("categories:editTooltip")}
              sx={{ width: 44, height: 44 }}
              onClick={() => openEditDialog(category)}
            >
              <EditIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title={t("categories:deleteTooltip")}>
            <IconButton
              aria-label={t("categories:deleteTooltip")}
              color="error"
              sx={{ width: 44, height: 44 }}
              onClick={() => openDeleteDialog(category)}
            >
              <DeleteIcon />
            </IconButton>
          </Tooltip>
        </>
      ),
    }));

  const renderColumn = (
    type: CategoryType,
    headingKey: string,
    ctaKey: string,
    emptyHeadingKey: string,
    emptyBodyKey: string,
    categories: Category[],
  ) => (
    <Box
      data-testid={`categories-column-${type}`}
      sx={{
        flex: 1,
        p: 3,
        backgroundColor: "background.paper",
        border: 1,
        borderColor: "leaf.main",
        borderRadius: 1,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 2 }}>
        <Typography variant="h6" component="h2">
          {t(headingKey)}
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openCreateDialog(type)}>
          {t(ctaKey)}
        </Button>
      </Box>
      <LedgerTable
        columns={[{ label: t("categories:col.name") }]}
        rows={buildRows(categories)}
        loading={isLoading}
        loadingLabel={t("categories:loadingLabel")}
        emptyHeading={t(emptyHeadingKey)}
        emptyBody={t(emptyBodyKey)}
      />
    </Box>
  );

  const dialog = (
    <Dialog open={dialogState.open} onClose={closeDialog} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{dialogTitle()}</DialogTitle>
      <DialogContent>
        <Controller
          name="name"
          control={control}
          rules={{ required: true }}
          render={({ field }) => (
            <TextField {...field} label={t("categories:nameFieldLabel")} fullWidth margin="normal" required />
          )}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog}>{t("categories:cancelButton")}</Button>
        <Button
          variant="contained"
          onClick={onSubmit}
          disabled={isEditMode ? !isDirty : !canSubmitCreate}
        >
          {isEditMode ? t("categories:saveButton") : t("categories:addButton")}
        </Button>
      </DialogActions>
    </Dialog>
  );

  // D-03 / SP-4: the bespoke delete Dialog is migrated onto the shared garnet
  // DestructiveConfirmDialog. Only the confirm SHELL changes -- handleConfirmDelete
  // (and its verbatim status === 409 → deleteInUse in-use branch, Pitfall 4) is
  // untouched. busy gates both buttons while the delete mutation is in flight.
  const deleteDialog = (
    <DestructiveConfirmDialog
      open={deleteDialogState.open}
      title={t("categories:deleteDialogTitle")}
      body={t("categories:deleteDialogBody")}
      confirmLabel={t("categories:deleteConfirmButton")}
      cancelLabel={t("categories:cancelButton")}
      busy={deleteCategory.isPending}
      onConfirm={handleConfirmDelete}
      onClose={closeDeleteDialog}
    />
  );

  const snackbarMessage = (): string => {
    switch (snackbar.kind) {
      case "saved":
        return t("categories:savedFeedback");
      case "saveError":
        return t("categories:saveErrorFeedback");
      case "deleted":
        return t("categories:deletedFeedback");
      case "deleteError":
        return t("categories:deleteErrorFeedback");
      case "deleteInUse":
        return t("categories:deleteInUseError");
    }
  };

  const feedback = (
    <Snackbar open={snackbar.open} autoHideDuration={4000} onClose={closeSnackbar}>
      <Alert
        severity={
          snackbar.kind === "saveError" || snackbar.kind === "deleteError" || snackbar.kind === "deleteInUse"
            ? "error"
            : "success"
        }
      >
        {snackbarMessage()}
      </Alert>
    </Snackbar>
  );

  if (isLoading) {
    return (
      <Container maxWidth="md" sx={{ py: 3 }}>
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("categories:loadingLabel")} />
        </Box>
      </Container>
    );
  }

  if (isError) {
    return (
      <Container maxWidth="md" sx={{ py: 3 }}>
        <Box sx={{ mt: 6 }}>
          <Alert severity="error">{t("common:genericError")}</Alert>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Masthead title={t("categories:pageHeading")} />
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 3, mt: 3 }}>
        {renderColumn(
          "expense",
          "categories:expenseColumnHeading",
          "categories:addExpenseCta",
          "categories:expenseEmptyHeading",
          "categories:expenseEmptyBody",
          sortedExpense,
        )}
        {renderColumn(
          "income",
          "categories:incomeColumnHeading",
          "categories:addIncomeCta",
          "categories:incomeEmptyHeading",
          "categories:incomeEmptyBody",
          sortedIncome,
        )}
      </Box>
      {dialog}
      {deleteDialog}
      {feedback}
    </Container>
  );
}
