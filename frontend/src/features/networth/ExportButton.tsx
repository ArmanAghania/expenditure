import { useState } from "react";
import { Alert, Button, CircularProgress, Snackbar } from "@mui/material";
import FileDownloadOutlined from "@mui/icons-material/FileDownloadOutlined";
import { useTranslation } from "react-i18next";
import { downloadExport } from "../../lib/api/useNetWorth";

// ExportButton (EXPORT-01 / D-08, UI-SPEC §5) -- the page's ONE action. A single outlined-accent
// button that triggers the synchronous ZIP download via the imperative downloadExport (10-06):
//   * while in flight the button is DISABLED (prevents double-submit, T-10-exporterr), its label
//     becomes "Preparing..." and a CircularProgress replaces the icon;
//   * a failed export NEVER fails silently -- the try/catch surfaces an error Snackbar; success
//     shows a success Snackbar;
//   * no async job / progress UI (async deferred, D-08) -- one synchronous download.

type SnackbarState = { open: boolean; message: string; severity: "success" | "error" };

export function ExportButton() {
  const { t } = useTranslation("networth");
  const [pending, setPending] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    message: "",
    severity: "success",
  });

  const closeSnackbar = () => setSnackbar((s) => ({ ...s, open: false }));

  const handleExport = async () => {
    setPending(true);
    try {
      await downloadExport();
      setSnackbar({ open: true, message: t("export.success"), severity: "success" });
    } catch {
      setSnackbar({ open: true, message: t("export.error"), severity: "error" });
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        color="primary"
        disabled={pending}
        onClick={handleExport}
        startIcon={
          pending ? <CircularProgress size={16} color="inherit" /> : <FileDownloadOutlined />
        }
      >
        {pending ? t("export.loading") : t("export.button")}
      </Button>
      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert severity={snackbar.severity} onClose={closeSnackbar}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
