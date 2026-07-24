import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import {
  useDeleteAttachment,
  type Attachment,
  type AttachmentTarget,
} from "../../lib/api/useAttachments";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

type Props = {
  open: boolean;
  onClose: () => void;
  attachment: Attachment | null;
  target: AttachmentTarget;
  onDeleted: () => void;
  onError: (key: string) => void;
};

// D-12: deleting an attachment destroys the underlying S3 object irreversibly, so
// this is a genuine confirmation gate — NOT the house reversible-by-default
// Snackbar. The confirm button is the phase's first genuine Destructive
// action-color use (`color="error"`, UI-SPEC Note 1); there is deliberately no
// reversal affordance anywhere, because the bytes are gone and cannot be
// re-created from client state (UI-SPEC Note 2). The delete hook is idempotent:
// an already-gone S3 object still returns success from the backend (T-07-11), so
// it surfaces here as the success path.
export function DeleteAttachmentConfirm({
  open,
  onClose,
  attachment,
  target,
  onDeleted,
  onError,
}: Props) {
  const { t } = useTranslation(["attachments", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const del = useDeleteAttachment();
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    if (!attachment) return;
    setBusy(true);
    try {
      await del.mutateAsync({ id: attachment.id, target });
      onDeleted();
    } catch {
      onError("deleteError");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth {...dialogProps}>
      <DialogTitle>{t("attachments:deleteConfirmTitle")}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t("attachments:deleteConfirmBody")}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t("attachments:deleteConfirmDismiss")}
        </Button>
        <Button
          color="error"
          variant="contained"
          onClick={handleConfirm}
          disabled={busy || !attachment}
        >
          {t("attachments:deleteConfirmButton")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
