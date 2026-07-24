import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Snackbar,
  Stack,
  Typography,
} from "@mui/material";
import { type Attachment, type AttachmentTarget } from "../../lib/api/useAttachments";
import { AttachmentGallery } from "./AttachmentGallery";
import { AttachmentUploader } from "./AttachmentUploader";
import { DeleteAttachmentConfirm } from "./DeleteAttachmentConfirm";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

type Props = {
  open: boolean;
  onClose: () => void;
  target: AttachmentTarget;
  subtitle?: string;
};

type Toast = { open: boolean; message: string; severity: "success" | "error" };

// D-08: the shared post-hoc management surface (the MarkCashedPaidDialog
// cross-surface model). It composes the 07-05 AttachmentGallery (top) + the
// AttachmentUploader in `immediate` mode (bottom) for an already-saved record, so
// receipts can be added/removed without a full edit round-trip. The gallery only
// EMITS onRequestDelete; the Destructive confirm (07-06) is opened here with the
// pending attachment carried in local state. Every mutation inside already
// invalidates the host list query (07-02 hooks), so the row indicator is current
// when the dialog closes. Delete feedback is a no-reversal Snackbar (D-12).
export function AttachmentsDialog({ open, onClose, target, subtitle }: Props) {
  const { t } = useTranslation(["attachments", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const [pendingDelete, setPendingDelete] = useState<Attachment | null>(null);
  const [toast, setToast] = useState<Toast>({ open: false, message: "", severity: "success" });

  const notify = (message: string, severity: Toast["severity"]) =>
    setToast({ open: true, message, severity });
  const closeToast = () => setToast((s) => ({ ...s, open: false }));

  return (
    <>
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" {...dialogProps}>
        <DialogTitle>{t("attachments:dialogTitle")}</DialogTitle>
        <DialogContent>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {subtitle}
            </Typography>
          )}
          <Stack spacing={2} sx={{ mt: 1 }}>
            <AttachmentGallery target={target} onRequestDelete={setPendingDelete} />
            <Divider />
            <AttachmentUploader
              target={target}
              mode="immediate"
              onError={(key) => notify(t(`attachments:${key}`), "error")}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t("common:cancel")}</Button>
        </DialogActions>
      </Dialog>

      <DeleteAttachmentConfirm
        open={pendingDelete != null}
        attachment={pendingDelete}
        target={target}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          setPendingDelete(null);
          notify(t("attachments:deleteSuccess"), "success");
        }}
        onError={(key) => {
          setPendingDelete(null);
          notify(t(`attachments:${key}`), "error");
        }}
      />

      {/* No-reversal feedback (D-12): the bytes are gone, so there is no action. */}
      <Snackbar open={toast.open} autoHideDuration={5000} onClose={closeToast}>
        <Alert severity={toast.severity} onClose={closeToast}>
          {toast.message}
        </Alert>
      </Snackbar>
    </>
  );
}
