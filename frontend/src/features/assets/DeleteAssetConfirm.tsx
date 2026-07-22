import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DestructiveConfirmDialog } from "../../components/almanac";
import { useDeleteAsset, type Asset } from "../../lib/api/useAssets";

// DeleteAssetConfirm (UISC-03 §Screen 5 / D-03) -- a manual asset carries an
// append-only valuation-history audit trail that feeds Phase 10 and cannot be
// faithfully restored from transient client state, so its deletion is a hard
// CONFIRMATION gate rather than the house reversible Snackbar (the currency-holding
// delete keeps the reversible + Undo path). Migrated onto the shared garnet
// DestructiveConfirmDialog primitive (Phase 14): the confirm is now the Destructive
// error color. This component keeps ONLY the mutation wiring (useDeleteAsset + busy +
// onDeleted/onError) and delegates the shell + copy to the shared primitive. There is
// no reversal affordance -- on success the host shows a plain no-reversal Snackbar.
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
    <DestructiveConfirmDialog
      open={open}
      title={t("assets:delete.confirmTitle")}
      body={t("assets:delete.confirmBody")}
      confirmLabel={t("transactions:deleteTooltip")}
      cancelLabel={t("assets:delete.dismiss")}
      busy={busy}
      onConfirm={handleConfirm}
      onClose={onClose}
    />
  );
}
