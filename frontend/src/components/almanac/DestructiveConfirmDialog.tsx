import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

export type DestructiveConfirmDialogProps = {
  /** Controls visibility — parent owns open state. */
  open: boolean;
  /** Serif heading, e.g. "Delete {item}?" / «حذف {item}؟» — supplied by the caller (i18n). */
  title: string;
  /** Body copy, e.g. "This can't be undone." / «این عمل قابل بازگشت نیست.» */
  body: string;
  /** Garnet confirm label, e.g. "Delete". */
  confirmLabel: string;
  /** Escape/dismiss label, e.g. "Cancel". */
  cancelLabel: string;
  /** Gates both buttons while an async confirm is in flight. */
  busy?: boolean;
  /** Fired when the garnet confirm button is pressed. */
  onConfirm: () => void;
  /** Fired on cancel / backdrop / escape. */
  onClose: () => void;
};

/**
 * Reusable garnet destructive-confirmation Dialog (UICO-01, D-14-01).
 *
 * A purely presentational shell: it renders a manuscript panel Dialog with a serif
 * `sectionHeading` title (via the theme MuiDialogTitle override), `body1` content, a
 * plain escape Button, and a garnet `color="error" variant="contained"` confirm Button.
 * It mutates no data — all copy and both callbacks arrive via props, so consuming screens
 * (Phase 17 ledger deletes) supply the real i18n strings and mutation handlers.
 */
export function DestructiveConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onClose,
}: DestructiveConfirmDialogProps) {
  const dialogProps = useResponsiveDialogProps();
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth {...dialogProps}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button
          color="error"
          variant="contained"
          onClick={onConfirm}
          disabled={busy}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
