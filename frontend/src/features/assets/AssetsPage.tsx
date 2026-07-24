import { useRef, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Container,
  IconButton,
  Snackbar,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import CurrencyExchangeIcon from "@mui/icons-material/CurrencyExchange";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import SavingsIcon from "@mui/icons-material/Savings";
import ApartmentIcon from "@mui/icons-material/Apartment";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import Inventory2Icon from "@mui/icons-material/Inventory2";
// Phase-9 live-priced kinds -- export names verified in the running container
// against @mui/icons-material before import (the -Outlined lesson / UI-SPEC Note
// #7): Toll.js / CurrencyBitcoin.js / CandlestickChart.js all present.
import TollIcon from "@mui/icons-material/Toll";
import CurrencyBitcoinIcon from "@mui/icons-material/CurrencyBitcoin";
import CandlestickChartIcon from "@mui/icons-material/CandlestickChart";
import { useTranslation } from "react-i18next";
import {
  useAssetsQuery,
  useDeleteAsset,
  useCreateAsset,
  type Asset,
  type AssetKind,
} from "../../lib/api/useAssets";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import { formatMoney, type CurrencyCode } from "../../lib/money/formatMoney";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { plainDecimal } from "./plainDecimal";
import { useLocale } from "../locale/LocaleProvider";
import { StalePriceBadge } from "./StalePriceBadge";
import { AddAssetDialog } from "./AddAssetDialog";
import { ManualAssetAccordion } from "./ManualAssetAccordion";
import { UpdateValuationDialog } from "./UpdateValuationDialog";
import { DeleteAssetConfirm } from "./DeleteAssetConfirm";
import { Masthead, StatFigure } from "../../components/almanac";
import { useGSAP, stagger, prefersReducedMotion } from "../../motion";
import {
  absDecimal,
  addDecimals,
  divideDecimals,
  isZeroDecimal,
  percentString,
  subtractDecimals,
} from "../../lib/money/decimalMath";

// AssetsPage (UISC-03, 17-UI-SPEC §Screen 5) -- the almanac re-skin of the assets
// ledger: a screen-local DENSE table (kind · name · symbol · quantity · value,
// reusing LedgerBand/PredictedVsActualCard grammar -- microLabel headers, `.figure`
// mono cells on `leaf` hairlines) with three load-bearing forks:
//   * gold-assay (D-04): emphasis="gold" on the VALUE figure ONLY when
//     asset.kind === "gold"; currency/crypto/tse/manual rows stay neutral ivory
//     (the exact LedgerBand r.key === "gold" pattern, LedgerRow tint).
//   * a blend-safe total-value count-up hero (D-05): asset.value is already in
//     default_currency, so the addDecimals sum needs no per-currency guard; a single
//     null contribution degrades to the em-dash (never a false 0).
//   * the manual hard-delete migrated onto the garnet DestructiveConfirmDialog (D-03);
//     the currency-holding delete stays reversible + Undo.
//
// Money discipline (RULE A / CLAUDE.md): every value/gain/total figure renders via
// formatMoney on decimal STRINGS; derived rate/percent use BigInt string math
// (decimalMath), never a float coercion. Asset QUANTITY is NOT money -- it renders via
// plainDecimal + a unit token (crypto 8dp must not truncate), never formatMoney. The
// value figure is always neutral except the gold-assay tint; only the gain/loss delta
// carries color. StalePriceBadge is reused verbatim -- a stale value is shown, never blanked.

type KindFilter = "all" | AssetKind;

const KIND_FILTERS: KindFilter[] = [
  "all",
  "currency",
  "gold",
  "crypto",
  "tse",
  "manual",
];

// Figure-column geometry so header, body, and total cells align (logical-end value).
const KIND_COL = { width: 128, flexShrink: 0 } as const;
const SYMBOL_COL = { width: 88, flexShrink: 0 } as const;
const VALUE_COL = { width: 168, flexShrink: 0 } as const;
const ACTIONS_COL = { width: 96, flexShrink: 0 } as const;

// gold/crypto rows localize their primary label CLIENT-SIDE via the 09-02
// instrument.*/coin.* i18n keys (so «طلای ۱۸ عیار»/«بیت‌کوین» render in the active
// locale); the serializer's display_name is only a locale-neutral English
// fallback. These map the catalog symbol (backend instruments.py) to the i18n
// key suffix. tse instead uses the server-supplied Persian company name.
const GOLD_LABEL_KEYS: Record<string, string> = {
  gold18k: "gold18k",
  coin_emami: "coinEmami",
  coin_bahar: "coinBahar",
  coin_half: "coinHalf",
  coin_quarter: "coinQuarter",
};
const CRYPTO_LABEL_KEYS: Record<string, string> = {
  BTC: "btc",
  ETH: "eth",
  USDT: "usdt",
};

type SnackbarState = {
  open: boolean;
  message: string;
  severity: "success" | "error" | "info";
  // Present only for the reversible currency delete -- carries the original
  // holding so Undo can re-create it exactly (trivially re-creatable, §5).
  deletedAsset?: Asset;
};

export function AssetsPage() {
  const { t } = useTranslation(["assets", "transactions", "cheques", "common"]);
  const { locale } = useLocale();
  const theme = useTheme();
  // Below md the dense asset ledger REFLOWS into stacked blocks so edit/delete never clip.
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const scope = useRef<HTMLDivElement>(null);
  const { data: settings } = useUserSettingsQuery();
  const defaultCurrency = (settings?.default_currency ?? "IRR") as CurrencyCode;

  const [filter, setFilter] = useState<KindFilter>("all");

  const {
    data: assets = [],
    isLoading,
    isError,
  } = useAssetsQuery(filter === "all" ? {} : { kind: filter });
  const deleteAsset = useDeleteAsset();
  const createAsset = useCreateAsset();

  // Call-time reduced-motion read (hard guard): suppresses the hero count-up and
  // mirrors the stagger guard in the load sequence below.
  const reducedMotion = prefersReducedMotion();

  // Blend-safe total-value (D-05 / SP-3): asset.value is ALREADY pivoted to
  // default_currency, so the addDecimals fold needs NO per-currency guard here. A
  // single null contribution makes the sum indeterminate -> "" (the hero + gold
  // total row render the neutral em-dash via formatMoney), never a false 0.
  const total = ((): string => {
    let acc = "0";
    for (const a of assets) {
      if (a.value == null) return "";
      acc = addDecimals(acc, a.value);
    }
    return acc;
  })();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Asset | null>(null);
  // Manual-asset dialogs: Update-valuation APPENDS a dated snapshot; Delete is a
  // GARNET DestructiveConfirmDialog gate (no Undo -- the append-only history can't be
  // faithfully re-created, §5 / D-03), unlike the reversible currency delete.
  const [valuationTarget, setValuationTarget] = useState<Asset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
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
  const openEditDialog = (asset: Asset) => {
    setEditTarget(asset);
    setDialogOpen(true);
  };
  const closeDialog = () => setDialogOpen(false);

  const handleDelete = async (asset: Asset) => {
    try {
      await deleteAsset.mutateAsync(asset.id);
      // Currency delete is reversible-by-default: info Snackbar + accent Undo.
      setSnackbar({
        open: true,
        message: t("assets:feedback.deleted"),
        severity: "info",
        deletedAsset: asset,
      });
    } catch {
      notify(t("assets:feedback.deleteError"), "error");
    }
  };

  const handleUndoDelete = async () => {
    const asset = snackbar.deletedAsset;
    setSnackbar((s) => ({ ...s, open: false }));
    if (!asset) return;
    try {
      // Re-create the holding from its captured quantity/cost (§5). Wrapped in
      // try/catch -> generic error on failure.
      await createAsset.mutateAsync({
        kind: asset.kind,
        subtype: asset.subtype,
        name: asset.name,
        symbol: asset.symbol,
        quantity: asset.quantity ?? undefined,
        cost_basis: asset.cost_basis ?? undefined,
        cost_currency: asset.cost_currency || undefined,
      });
    } catch {
      notify(t("assets:feedback.deleteError"), "error");
    }
  };

  // Kind badge + neutral glyph (no semantic color -- type label, not a state).
  const kindBadge = (asset: Asset) => {
    if (asset.kind === "currency") {
      return { label: t("assets:kind.currency"), Glyph: CurrencyExchangeIcon };
    }
    // Phase-9 live-priced kinds -- neutral outlined chip + a verified glyph.
    if (asset.kind === "gold") {
      return { label: t("assets:kind.gold"), Glyph: TollIcon };
    }
    if (asset.kind === "crypto") {
      return { label: t("assets:kind.crypto"), Glyph: CurrencyBitcoinIcon };
    }
    if (asset.kind === "tse") {
      return { label: t("assets:kind.tse"), Glyph: CandlestickChartIcon };
    }
    switch (asset.subtype) {
      case "real_estate":
        return { label: t("assets:kind.realEstate"), Glyph: ApartmentIcon };
      case "vehicle":
        return { label: t("assets:kind.vehicle"), Glyph: DirectionsCarIcon };
      default:
        return { label: t("assets:kind.other"), Glyph: Inventory2Icon };
    }
  };

  // The row's primary label. tse uses the SERVER-supplied Persian company name
  // (display_name/resolved_name -- always a plain string, never an {en,fa} dict,
  // never hardcoded). gold/crypto localize CLIENT-SIDE via the 09-02
  // instrument.*/coin.* keys (display_name is only the English fallback). All
  // other kinds keep the plain name/symbol.
  const primaryLabel = (asset: Asset): string => {
    if (asset.kind === "gold") {
      const key = GOLD_LABEL_KEYS[asset.symbol];
      return key ? t(`assets:instrument.${key}`) : asset.display_name || asset.symbol;
    }
    if (asset.kind === "crypto") {
      const key = CRYPTO_LABEL_KEYS[asset.symbol];
      return key ? t(`assets:coin.${key}`) : asset.display_name || asset.symbol;
    }
    if (asset.kind === "tse") {
      return asset.display_name || asset.resolved_name || asset.name || asset.symbol;
    }
    return asset.name || asset.symbol;
  };

  // The value in default_currency -- always NEUTRAL (text.primary) EXCEPT the
  // gold-assay tint. A never-fetched holding has a null value; the last-known figure
  // is still shown when present and the StalePriceBadge signals staleness alongside.
  const valueText = (asset: Asset): string =>
    asset.value != null ? formatMoney(asset.value, defaultCurrency, locale) : "—";

  // Grammatical plural selector for row.coins/row.shares -- STRING-only (a "1" /
  // "1.0" quantity is singular), never a Number coercion (the display amount is
  // always the exact plainDecimal string; count only picks _one vs _other).
  const isSingularQty = (q: string | null): boolean =>
    q != null && /^0*1(\.0+)?$/.test(q.trim());

  const secondaryLine = (asset: Asset): ReactNode => {
    // Phase-9 live-priced kinds: the quantity is a natural-unit QUANTITY, not
    // currency -- render a plain digit-localized decimal + unit token via the
    // 09-02 row.* keys. NEVER formatMoney (crypto 8dp must not truncate,
    // T-09-precision); only the default_currency value figure uses formatMoney.
    if (asset.kind === "gold" || asset.kind === "crypto" || asset.kind === "tse") {
      const amount = plainDecimal(asset.quantity, locale);
      let quantityNode: ReactNode;
      if (asset.kind === "crypto") {
        // row.coinAmount "{{amount}} {{symbol}}" -- the whole run is <bdi>-isolated
        // so the Latin ticker never reorders the digit run in an RTL row (T-09-bidi).
        quantityNode = (
          <bdi>
            {t("assets:row.coinAmount", { amount, symbol: asset.unit || asset.symbol })}
          </bdi>
        );
      } else if (asset.kind === "gold" && asset.unit === "coin") {
        quantityNode = t("assets:row.coins", { amount, count: isSingularQty(asset.quantity) ? 1 : 2 });
      } else if (asset.kind === "gold") {
        quantityNode = t("assets:row.grams", { amount });
      } else {
        quantityNode = t("assets:row.shares", { amount, count: isSingularQty(asset.quantity) ? 1 : 2 });
      }
      // Optional cost-basis caption -- reused verbatim from the currency row
      // (gain/loss itself is rendered separately by renderGainLoss).
      const cost =
        asset.cost_basis != null
          ? t("assets:row.costBasis", {
              amount: formatMoney(
                asset.cost_basis,
                (asset.cost_currency || "IRR") as CurrencyCode,
                locale,
              ),
            })
          : null;
      return (
        <>
          {quantityNode}
          {cost ? ` · ${cost}` : null}
        </>
      );
    }

    const holdingCurrency = asset.symbol as CurrencyCode;
    const bits: string[] = [];
    if (asset.quantity != null) {
      bits.push(
        t("assets:row.quantityHeld", {
          amount: formatMoney(asset.quantity, holdingCurrency, locale),
        }),
      );
      // Rate line "$1 = IRR 900,000": IRR-per-unit derived from value_irr /
      // quantity via string math (never Number). IRR formats to 0 places.
      if (asset.value_irr != null && !isZeroDecimal(asset.quantity)) {
        const rate = divideDecimals(asset.value_irr, asset.quantity, 0);
        bits.push(
          t("assets:row.rate", {
            one: formatMoney("1", holdingCurrency, locale),
            value: formatMoney(rate, "IRR", locale),
          }),
        );
      }
    }
    if (asset.cost_basis != null) {
      bits.push(
        t("assets:row.costBasis", {
          amount: formatMoney(
            asset.cost_basis,
            (asset.cost_currency || "IRR") as CurrencyCode,
            locale,
          ),
        }),
      );
    }
    return bits.join(" · ");
  };

  // Gain/loss delta -- ONLY when a cost basis exists (gain != null). The value
  // figure stays neutral; only THIS delta is colored (green up / red down /
  // neutral break-even). Percentage is gain relative to cost (both IRR).
  const renderGainLoss = (asset: Asset) => {
    if (asset.gain == null) return null;
    if (isZeroDecimal(asset.gain)) {
      return (
        <Typography variant="body2" color="text.secondary">
          {t("assets:row.breakEven")}
        </Typography>
      );
    }
    const isLoss = asset.gain.startsWith("-");
    const magnitude = formatMoney(absDecimal(asset.gain), defaultCurrency, locale);

    let percentText = "";
    if (asset.value_irr != null) {
      const cost = subtractDecimals(asset.value_irr, asset.gain);
      if (!isZeroDecimal(cost)) {
        const pct = percentString(absDecimal(asset.gain), absDecimal(cost), 1);
        percentText = `${locale === "fa" ? toPersianDigits(pct) : pct}%`;
      }
    }

    const label = percentText
      ? isLoss
        ? t("assets:row.loss", { amount: magnitude, percent: percentText })
        : t("assets:row.gain", { amount: magnitude, percent: percentText })
      : `${isLoss ? "−" : "+"}${magnitude}`;

    const Glyph = isLoss ? TrendingDownIcon : TrendingUpIcon;
    const color = isLoss ? "error.main" : "success.main";
    return (
      <Box
        sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.25, color }}
      >
        <Glyph fontSize="small" />
        <Typography variant="body2" sx={{ color }}>
          <bdi>{label}</bdi>
        </Typography>
      </Box>
    );
  };

  // A non-manual dense table row (kind · name · symbol · quantity · value + actions).
  // Manual assets keep the ManualAssetAccordion (accordion-in-table, Q4) instead.
  const renderDataRow = (asset: Asset) => {
    const { label: badgeLabel, Glyph } = kindBadge(asset);
    // Gold-assay (D-04): the value figure is gold-tinted ONLY for kind === "gold";
    // every other kind stays neutral ivory (the exact LedgerBand r.key === "gold"
    // pattern -> the LedgerRow tint).
    const emphasis: "gold" | "neutral" = asset.kind === "gold" ? "gold" : "neutral";
    const actionsNode = (
      <>
        <Tooltip title={t("transactions:editTooltip")}>
          <IconButton
            aria-label={t("transactions:editTooltip")}
            sx={{ width: 44, height: 44 }}
            onClick={() => openEditDialog(asset)}
          >
            <EditIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title={t("transactions:deleteTooltip")}>
          <IconButton
            aria-label={t("transactions:deleteTooltip")}
            sx={{ width: 44, height: 44 }}
            onClick={() => handleDelete(asset)}
          >
            <DeleteOutlinedIcon />
          </IconButton>
        </Tooltip>
      </>
    );

    // Mobile (<md): stacked block — name + value on line 1, kind/symbol/stale on line 2,
    // quantity + gain/loss on line 3, actions on line 4. Nothing off-screen.
    if (isMobile) {
      return (
        <Box
          key={asset.id}
          className="ledger-row"
          sx={{ py: 1.5, borderBottom: `1px solid ${theme.palette.leaf.main}`, display: "flex", flexDirection: "column", gap: 0.5 }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 1 }}>
            <Typography variant="body1" component="div" noWrap sx={{ minWidth: 0, textAlign: "start", color: "text.primary" }}>
              {primaryLabel(asset)}
            </Typography>
            <Typography
              className="figure"
              component="div"
              data-testid={`asset-value-${asset.id}`}
              style={{ color: emphasis === "gold" ? theme.palette.gold.main : theme.palette.text.primary }}
              sx={{ flexShrink: 0, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}
            >
              <bdi>{valueText(asset)}</bdi>
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Chip variant="outlined" size="small" icon={<Glyph fontSize="small" />} label={badgeLabel} />
            <Typography variant="body2" component="div" sx={{ color: "text.secondary" }}>
              <bdi>{asset.symbol}</bdi>
            </Typography>
            <StalePriceBadge lastSuccessfulFetchAt={asset.last_successful_fetch_at} isStale={asset.is_stale} />
          </Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography variant="body2" component="div" sx={{ color: "text.secondary", minWidth: 0 }}>
              {secondaryLine(asset)}
            </Typography>
            {renderGainLoss(asset)}
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>{actionsNode}</Box>
        </Box>
      );
    }

    return (
      <Box
        key={asset.id}
        className="ledger-row"
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          py: 1,
          borderBottom: `1px solid ${theme.palette.leaf.main}`,
        }}
      >
        {/* kind -- lighter marker (Chip + glyph), never a status seal (D-02). */}
        <Box sx={KIND_COL}>
          <Chip
            variant="outlined"
            size="small"
            icon={<Glyph fontSize="small" />}
            label={badgeLabel}
          />
        </Box>
        {/* name */}
        <Typography
          variant="body1"
          component="div"
          noWrap
          sx={{ flex: 1, minWidth: 0, textAlign: "start", color: "text.primary" }}
        >
          {primaryLabel(asset)}
        </Typography>
        {/* symbol */}
        <Typography
          variant="body2"
          component="div"
          noWrap
          sx={{ ...SYMBOL_COL, color: "text.secondary" }}
        >
          <bdi>{asset.symbol}</bdi>
        </Typography>
        {/* quantity -- plainDecimal + unit for gold/crypto/tse (NOT money); the
            currency holding line keeps its quantityHeld + derived rate. */}
        <Typography
          variant="body2"
          component="div"
          sx={{ flex: 1, minWidth: 0, textAlign: "end", color: "text.secondary" }}
        >
          {secondaryLine(asset)}
        </Typography>
        {/* value (gold-assay tint) + StalePriceBadge + gain/loss delta. */}
        <Box sx={{ ...VALUE_COL, display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
            <Typography
              className="figure"
              component="div"
              data-testid={`asset-value-${asset.id}`}
              // Inline color so the gold-assay tint is deterministic (mirrors
              // LedgerRow.tsx:115 -- gold.main for gold, text.primary otherwise).
              style={{
                color:
                  emphasis === "gold"
                    ? theme.palette.gold.main
                    : theme.palette.text.primary,
              }}
              sx={{ fontVariantNumeric: "tabular-nums" }}
            >
              <bdi>{valueText(asset)}</bdi>
            </Typography>
            <StalePriceBadge
              lastSuccessfulFetchAt={asset.last_successful_fetch_at}
              isStale={asset.is_stale}
            />
          </Box>
          {renderGainLoss(asset)}
        </Box>
        {/* actions -- neutral trash (currency delete is reversible + Undo). */}
        <Box sx={{ ...ACTIONS_COL, display: "flex", justifyContent: "flex-end" }}>
          {actionsNode}
        </Box>
      </Box>
    );
  };

  const renderRow = (asset: Asset) =>
    asset.kind === "manual" ? (
      <ManualAssetAccordion
        key={asset.id}
        asset={asset}
        onEdit={openEditDialog}
        onUpdateValuation={setValuationTarget}
        onDelete={setDeleteTarget}
      />
    ) : (
      renderDataRow(asset)
    );

  // The ONE orchestrated load sequence: the Masthead self-draws its gold rule; here
  // the ledger rows stagger in. The stagger helper self-guards reduced-motion (snaps
  // every row to its final static state) at call time.
  useGSAP(
    () => {
      stagger(".ledger-row");
    },
    { scope, dependencies: [assets] },
  );

  // Dense-table header row -- microLabel columns; value stays logical-end aligned.
  const tableHeader = (
    <Box
      sx={{
        display: { xs: "none", md: "flex" },
        alignItems: "center",
        gap: 2,
        pb: 0.5,
        borderBottom: `1px solid ${theme.palette.leaf.main}`,
      }}
    >
      <Typography variant="microLabel" component="div" sx={{ ...KIND_COL, color: "text.secondary" }}>
        {t("assets:col.kind")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ flex: 1, minWidth: 0, color: "text.secondary" }}
      >
        {t("assets:col.name")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ ...SYMBOL_COL, color: "text.secondary" }}
      >
        {t("assets:col.symbol")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ flex: 1, minWidth: 0, textAlign: "end", color: "text.secondary" }}
      >
        {t("assets:col.quantity")}
      </Typography>
      <Typography
        variant="microLabel"
        component="div"
        sx={{ ...VALUE_COL, textAlign: "end", color: "text.secondary" }}
      >
        {t("assets:col.value")}
      </Typography>
      <Box sx={ACTIONS_COL} />
    </Box>
  );

  const content = (() => {
    if (isLoading) {
      return (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
          <CircularProgress aria-label={t("assets:loadingAriaLabel")} />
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
    if (assets.length === 0) {
      // Two DISTINCT empty states -- never shared copy (UI-SPEC §2).
      if (filter !== "all") {
        return (
          <Box sx={{ textAlign: "center", mt: 6 }}>
            <Typography variant="body1" gutterBottom>
              {t("assets:empty.filtered")}
            </Typography>
            <Button variant="text" onClick={() => setFilter("all")} sx={{ mt: 1 }}>
              {t("assets:clearFilter")}
            </Button>
          </Box>
        );
      }
      return (
        <Box sx={{ textAlign: "center", mt: 6 }}>
          <SavingsIcon sx={{ fontSize: 48, color: "text.secondary" }} />
          <Typography variant="h6" sx={{ mt: 1 }}>
            {t("assets:empty.heading")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
            {t("assets:empty.body")}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("assets:addAsset")}
          </Button>
        </Box>
      );
    }
    return (
      <>
        {/* D-05 count-up hero: the screen's ONE count-up -- the blend-safe total
            value. NEUTRAL ivory (a total is not "income" -> never gold). countUp is
            on only for a real figure with motion allowed; a null contribution ->
            total === "" -> the em-dash via formatMoney, and no count-up. */}
        <Box data-testid="assets-total-hero" sx={{ mt: 3 }}>
          <StatFigure
            label={t("assets:hero.totalValue")}
            value={total}
            currency={defaultCurrency}
            countUp={total !== "" && !reducedMotion}
            emphasis="neutral"
          />
        </Box>
        <Box data-testid="assets-ledger" sx={{ mt: 2 }}>
          {tableHeader}
          {assets.map(renderRow)}
          {/* The one gold moment: the total sits above a gold border-top (D-04). */}
          <Box
            className="ledger-row ledger-total-row"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              py: 1,
              borderTop: `1px solid ${theme.palette.gold.main}`,
            }}
          >
            <Typography
              variant="body1"
              component="div"
              sx={{ flex: 1, minWidth: 0, fontWeight: 600, color: "text.primary" }}
            >
              {t("assets:hero.totalValue")}
            </Typography>
            <Typography
              className="figure"
              component="div"
              sx={{
                ...VALUE_COL,
                textAlign: "end",
                fontVariantNumeric: "tabular-nums",
                fontWeight: 600,
                color: "text.primary",
              }}
            >
              <bdi>{formatMoney(total, defaultCurrency, locale)}</bdi>
            </Typography>
            <Box sx={{ ...ACTIONS_COL, display: { xs: "none", md: "block" } }} />
          </Box>
        </Box>
      </>
    );
  })();

  return (
    <Container ref={scope} maxWidth="md" sx={{ py: 3 }}>
      {/* Compact almanac heading: the serif Masthead title with the primary "Add asset"
          (turq contained) in the action slot -- self-runs its gold-rule draw sweep. */}
      <Masthead
        title={t("assets:pageHeading")}
        action={
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            {t("assets:addAsset")}
          </Button>
        }
      />

      {/* Optional kind filter -- more kinds append here in Phase 9 (no re-layout). */}
      <ToggleButtonGroup
        value={filter}
        exclusive
        size="small"
        color="primary"
        sx={{ flexWrap: "wrap", mt: 2 }}
        onChange={(_, next: KindFilter | null) => {
          if (next) setFilter(next);
        }}
      >
        {KIND_FILTERS.map((value) => (
          <ToggleButton key={value} value={value}>
            {t(`assets:filter.${value}` as
              | "assets:filter.all"
              | "assets:filter.currency"
              | "assets:filter.gold"
              | "assets:filter.crypto"
              | "assets:filter.tse"
              | "assets:filter.manual")}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {content}

      <AddAssetDialog
        open={dialogOpen}
        onClose={closeDialog}
        asset={editTarget}
        onSaved={() => notify(t("assets:feedback.saved"))}
        onError={() => notify(t("assets:feedback.saveError"), "error")}
      />

      {valuationTarget && (
        <UpdateValuationDialog
          open={valuationTarget !== null}
          onClose={() => setValuationTarget(null)}
          asset={valuationTarget}
          onUpdated={() => {
            setValuationTarget(null);
            notify(t("assets:feedback.valuationUpdated"));
          }}
          onError={() => notify(t("assets:feedback.valuationUpdateError"), "error")}
        />
      )}

      {deleteTarget && (
        <DeleteAssetConfirm
          open={deleteTarget !== null}
          onClose={() => setDeleteTarget(null)}
          asset={deleteTarget}
          onDeleted={() => {
            setDeleteTarget(null);
            // Manual delete: a plain no-Undo confirmation Snackbar (the history
            // is gone; there is no reversal affordance, §5).
            notify(t("assets:feedback.deleted"));
          }}
          onError={() => {
            setDeleteTarget(null);
            notify(t("assets:feedback.deleteError"), "error");
          }}
        />
      )}

      <Snackbar open={snackbar.open} autoHideDuration={5000} onClose={closeSnackbar}>
        <Alert
          severity={snackbar.severity}
          action={
            snackbar.deletedAsset ? (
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
