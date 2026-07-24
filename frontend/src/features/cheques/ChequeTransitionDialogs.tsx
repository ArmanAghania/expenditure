import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { useBounceCheque, useCancelCheque, type Cheque } from "../../lib/api/useCheques";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// Bounce / Cancel confirmation dialog (UI-SPEC §3c). Bounce and Cancel are
// TERMINAL FSM transitions with no reverse edge and no undo endpoint, so they
// use a lightweight confirmation Dialog (NOT the reversible-by-default Undo
// Snackbar -- there is nothing to undo). The confirm button is deliberately
// NEUTRAL, never Destructive-red: no data is destroyed, the cheque stays
// visible (see UI-SPEC Notes #5 + the color contract). A 409/400
// invalid_transition (the cheque changed in another tab) surfaces the refetch
// copy via onInvalidTransition and the page re-syncs the list (T-06-26).

export type ChequeTransitionKind = "bounce" | "cancel";

export type ChequeTransitionDialogProps = {
  open: boolean;
  kind: ChequeTransitionKind;
  cheque: Cheque | null;
  onClose: () => void;
  onDone: (kind: ChequeTransitionKind) => void;
  onInvalidTransition: () => void;
  onError: () => void;
};

export function ChequeTransitionDialog({
  open,
  kind,
  cheque,
  onClose,
  onDone,
  onInvalidTransition,
  onError,
}: ChequeTransitionDialogProps) {
  const { t } = useTranslation(["cheques", "accounts", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const bounceCheque = useBounceCheque();
  const cancelCheque = useCancelCheque();

  const isBounce = kind === "bounce";
  const title = isBounce ? t("cheques:bounceConfirmTitle") : t("cheques:cancelConfirmTitle");
  const body = isBounce ? t("cheques:bounceConfirmBody") : t("cheques:cancelConfirmBody");
  const confirmLabel = isBounce
    ? t("cheques:bounceConfirmButton")
    : t("cheques:cancelConfirmButton");
  // The cancel dialog's dismiss reads "Keep cheque" to avoid the
  // "Cancel cancels the cancel" ambiguity; bounce uses the plain Cancel.
  const dismissLabel = isBounce ? t("accounts:cancelButton") : t("cheques:cancelConfirmDismiss");

  const handleConfirm = async () => {
    if (!cheque) return;
    try {
      if (isBounce) {
        await bounceCheque.mutateAsync(cheque.id);
      } else {
        await cancelCheque.mutateAsync(cheque.id);
      }
      onDone(kind);
      onClose();
    } catch (err) {
      // A 409 (or 400) invalid_transition means the cheque already changed
      // elsewhere -- surface the refetch copy and close so the page re-syncs.
      // Anything else is a generic failure.
      const status = (err as { status?: number }).status;
      const detail = (err as { body?: { detail?: string } }).body?.detail;
      if (status === 409 || detail === "invalid_transition") {
        onInvalidTransition();
        onClose();
      } else {
        onError();
      }
    }
  };

  const isPending = bounceCheque.isPending || cancelCheque.isPending;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{dismissLabel}</Button>
        {/* Neutral confirm (variant="contained" -> primary), never the
            destructive error color: a terminal transition destroys no data. */}
        <Button variant="contained" onClick={handleConfirm} disabled={isPending}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
