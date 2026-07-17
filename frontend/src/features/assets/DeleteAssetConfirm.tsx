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
import { useDeleteAsset, type Asset } from "../../lib/api/useAssets";

// DeleteAssetConfirm (UI-SPEC §5 / Notes #4) -- a manual asset carries an
// append-only valuation-history audit trail that feeds Phase 10 and cannot be
// faithfully restored from transient client state, so its deletion is a
// CONFIRMATION gate rather than the house reversible Snackbar (the currency-
// holding delete keeps the reversible path). Deliberately NEUTRAL: the confirm
// button uses the DEFAULT/primary color (never Destructive-red) because deleting
// your own app rows destroys no external object, unlike Phase 7's S3 bytes; the
// dismiss is a neutral "Keep". There is no reversal affordance -- on success the
// host shows a plain no-reversal "Asset deleted" Snackbar. The hook invalidates
// ["assets"] so the row disappears from the list.
export type DeleteAssetConfirmProps = {
  open: boolean;
  onClose: () => void;
  asset: Asset | null;
  onDeleted: () => void;
  onError: (key: string) => void;
};

export function DeleteAssetConfirm({
  open,
  onClose,
  asset,
  onDeleted,
  onError,
}: DeleteAssetConfirmProps) {
  const { t } = useTranslation(["assets", "transactions"]);
  const del = useDeleteAsset();
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    if (!asset) return;
    setBusy(true);
    try {
      await del.mutateAsync(asset.id);
      onDeleted();
    } catch {
      onError("deleteError");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{t("assets:delete.confirmTitle")}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t("assets:delete.confirmBody")}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t("assets:delete.dismiss")}
        </Button>
        {/* Neutral/primary confirm -- the default button color, never the
            Destructive error color. A manual asset's history can't be faithfully
            restored, so this is a confirm gate, but deleting your own rows
            destroys no external object (Notes #4). */}
        <Button variant="contained" onClick={handleConfirm} disabled={busy || !asset}>
          {t("transactions:deleteTooltip")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
