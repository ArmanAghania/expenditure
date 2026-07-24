import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, useForm } from "react-hook-form";
import DatePicker, { DateObject } from "react-multi-date-picker";
import { useAccountsQuery, type Account } from "../../lib/api/useAccounts";
import { useUserSettingsQuery } from "../../lib/api/useUserSettings";
import {
  useCreateCheque,
  useUpdateCheque,
  type Cheque,
  type ChequeDirection,
} from "../../lib/api/useCheques";
import { CURRENCY_OPTIONS } from "../../lib/currency/currencyOptions";
import { amountPatternFor } from "../../lib/money/formatMoney";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { dateObjectToApi, apiToDateObject } from "../../lib/date/apiDate";
import { useCalendarConfig, type CalendarPref } from "../../lib/date/dateAdapter";
import { useLocale } from "../locale/LocaleProvider";
import {
  AttachmentUploader,
  type AttachmentUploaderHandle,
} from "../shared/AttachmentUploader";
import { AttachmentGallery } from "../shared/AttachmentGallery";
import { DeleteAttachmentConfirm } from "../shared/DeleteAttachmentConfirm";
import { type Attachment, type AttachmentTarget } from "../../lib/api/useAttachments";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

// Add / Edit cheque dialog (UI-SPEC §3b). Reuses AddTransactionDialog's
// conventions verbatim (RHF + dirty-gating, currency-aware unsigned amount
// with dir="ltr" + Persian-digit normalization, calendar-boundary date
// picker, ToggleButtonGroup disabled in edit) but targets the cheque CRUD
// hooks. Direction determines the cash->expense/income wiring downstream, so
// like the transaction type toggle it is IMMUTABLE after create
// (disabled={isEditMode}). The FSM lifecycle field is server-controlled via
// the transition @actions only and is NEVER shown or edited here (T-06-25).

type ChequeCurrency = Cheque["currency"];

export type AddChequeDialogProps = {
  open: boolean;
  onClose: () => void;
  editTarget?: Cheque | null; // undefined/null = create mode
  onSaved: () => void;
  onError: () => void;
};

type ChequeFormValues = {
  direction: ChequeDirection;
  counterparty: string;
  amount: string;
  currency: ChequeCurrency;
  due_date: DateObject | null;
  linked_account: number | "";
  cheque_number: string;
  bank_name: string;
  note: string;
};

/**
 * Wire amounts are decimal strings at full storage precision ("5000.000").
 * The input shows the UNSIGNED magnitude with trailing fractional zeros
 * trimmed ("5000") so the prefill satisfies the per-currency unsigned pattern
 * (IRR allows 0 decimal places). String operations only -- amounts are never
 * coerced to a JS numeric type (Pitfall 5).
 */
function wireAmountToInput(amount: string): string {
  const unsigned = amount.replace(/^[-+]/, "");
  if (!unsigned.includes(".")) return unsigned;
  return unsigned.replace(/0+$/, "").replace(/\.$/, "");
}

export function AddChequeDialog({
  open,
  onClose,
  editTarget = null,
  onSaved,
  onError,
}: AddChequeDialogProps) {
  const { t } = useTranslation(["cheques", "transactions", "accounts", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const { data: settings } = useUserSettingsQuery();
  const calendarPref: CalendarPref =
    settings?.calendar_pref ?? (locale === "fa" ? "jalali" : "gregorian");
  const { calendar, locale: dateLocale } = useCalendarConfig(calendarPref);

  const { data: accounts = [] } = useAccountsQuery();
  const createCheque = useCreateCheque();
  const updateCheque = useUpdateCheque();

  const isEditMode = editTarget != null;

  // D-08 inline attachments (mirrors AddTransactionDialog). Create -> a staged
  // uploader fired AFTER the cheque saves; edit -> gallery + immediate uploader
  // for the saved cheque. The attachment resource is POSTed separately, so it
  // adds NO field to the cheque payload.
  const uploaderRef = useRef<AttachmentUploaderHandle>(null);
  const uploadErrorRef = useRef(false);
  const [pendingDelete, setPendingDelete] = useState<Attachment | null>(null);
  const [attachToast, setAttachToast] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const notifyAttach = (message: string, severity: "success" | "error") =>
    setAttachToast({ open: true, message, severity });
  const closeAttachToast = () => setAttachToast((s) => ({ ...s, open: false }));

  const attachmentTarget: AttachmentTarget | null = editTarget
    ? { type: "cheque", id: editTarget.id }
    : null;

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isDirty, errors },
  } = useForm<ChequeFormValues>({
    defaultValues: {
      direction: "issued",
      counterparty: "",
      amount: "",
      currency: "IRR",
      due_date: null,
      linked_account: "",
      cheque_number: "",
      bank_name: "",
      note: "",
    },
  });

  // (Re-)derive the form whenever the dialog opens or the edit target changes.
  // calendar/dateLocale are memoized per calendarPref so a late settings load
  // re-derives the date prefill in the user's real calendar.
  useEffect(() => {
    if (!open) return;
    if (editTarget) {
      reset({
        direction: editTarget.direction,
        counterparty: editTarget.counterparty,
        amount: wireAmountToInput(editTarget.amount),
        currency: editTarget.currency,
        due_date: apiToDateObject(editTarget.due_date, calendar, dateLocale),
        linked_account: editTarget.linked_account ?? "",
        cheque_number: editTarget.cheque_number ?? "",
        bank_name: editTarget.bank_name ?? "",
        note: editTarget.note ?? "",
      });
    } else {
      reset({
        direction: "issued",
        counterparty: "",
        amount: "",
        currency: "IRR",
        due_date: new DateObject({ calendar, locale: dateLocale }), // default: today
        linked_account: "",
        cheque_number: "",
        bank_name: "",
        note: "",
      });
    }
  }, [open, editTarget, calendar, dateLocale, reset]);

  const watchedDirection = watch("direction");
  const watchedCounterparty = watch("counterparty");
  const watchedCurrency = watch("currency");
  const watchedAmount = watch("amount");
  const watchedDate = watch("due_date");
  const watchedAccount = watch("linked_account");

  const isReceived = watchedDirection === "received";

  const activeAccounts = accounts.filter((a) => !a.is_archived);
  // Keep a prefilled-but-archived linked account selectable (labeled) so a
  // cheque linked to a now-archived account can still be edited.
  const accountOptions = (() => {
    if (isEditMode && typeof watchedAccount === "number") {
      const referenced = accounts.find((a) => a.id === watchedAccount);
      if (referenced?.is_archived && !activeAccounts.some((a) => a.id === referenced.id)) {
        return [...activeAccounts, referenced];
      }
    }
    return activeAccounts;
  })();
  const accountLabel = (a: Account): string =>
    a.is_archived ? `${a.name} (${t("accounts:archivedChip")})` : a.name;

  // Unsigned amount validation against the selected currency's decimal places.
  const trimmedAmount = watchedAmount.trim();
  const matchesPattern = amountPatternFor(watchedCurrency, "unsigned").test(trimmedAmount);
  const isZeroAmount = /^0*(\.0*)?$/.test(trimmedAmount);
  const showInvalidAmount = trimmedAmount.length > 0 && !matchesPattern;
  const showZeroAmount = trimmedAmount.length > 0 && matchesPattern && isZeroAmount;
  const isAmountValid = trimmedAmount.length > 0 && matchesPattern && !isZeroAmount;

  // Linked account is required for issued cheques, optional for received (a
  // received cheque may not map to one of the user's accounts until it clears).
  const accountRequired = !isReceived;
  const accountValid = accountRequired ? watchedAccount !== "" : true;

  const requiredValid =
    watchedCounterparty.trim().length > 0 && isAmountValid && watchedDate != null && accountValid;

  const primaryDisabled = isEditMode ? !isDirty || !requiredValid : !requiredValid;

  const onSubmit = handleSubmit(async (values) => {
    const due_date = values.due_date ? dateObjectToApi(values.due_date) : "";
    const linked_account = values.linked_account === "" ? null : (values.linked_account as number);
    try {
      if (isEditMode && editTarget) {
        await updateCheque.mutateAsync({
          id: editTarget.id,
          counterparty: values.counterparty.trim(),
          amount: values.amount.trim(),
          currency: values.currency,
          due_date,
          linked_account,
          cheque_number: values.cheque_number.trim(),
          bank_name: values.bank_name.trim(),
          note: values.note,
        });
        onSaved();
        onClose();
      } else {
        // The cheque saves FIRST; staged receipts upload AFTER against the new
        // id (T-07-13). A failed upload keeps the dialog open + reported without
        // rolling back the saved cheque.
        const created = await createCheque.mutateAsync({
          direction: values.direction,
          counterparty: values.counterparty.trim(),
          amount: values.amount.trim(),
          currency: values.currency,
          due_date,
          linked_account,
          cheque_number: values.cheque_number.trim(),
          bank_name: values.bank_name.trim(),
          note: values.note,
        });
        onSaved();
        uploadErrorRef.current = false;
        if (created?.id != null) {
          await uploaderRef.current?.uploadStaged({ type: "cheque", id: created.id });
        }
        if (!uploadErrorRef.current) onClose();
      }
    } catch {
      onError();
    }
  });

  const counterpartyLabel = isReceived ? t("cheques:fieldPayer") : t("cheques:fieldPayee");

  return (
    <>
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" {...dialogProps}>
      <DialogTitle>{isEditMode ? t("cheques:editTitle") : t("cheques:addCheque")}</DialogTitle>
      <DialogContent>
        {/* DOM order Issued/Received -- logical order flips with direction
            automatically (theme.direction), never hardcoded. Direction is
            locked in edit (it drives the cash->expense/income wiring). */}
        <Controller
          name="direction"
          control={control}
          render={({ field }) => (
            <ToggleButtonGroup
              value={field.value}
              exclusive
              onChange={(_, next: ChequeDirection | null) => {
                if (next) field.onChange(next);
              }}
              fullWidth
              color="primary"
              sx={{ mb: 1, mt: 1 }}
            >
              <ToggleButton value="issued" disabled={isEditMode}>
                {t("cheques:directionIssued")}
              </ToggleButton>
              <ToggleButton value="received" disabled={isEditMode}>
                {t("cheques:directionReceived")}
              </ToggleButton>
            </ToggleButtonGroup>
          )}
        />

        <Controller
          name="counterparty"
          control={control}
          rules={{ required: true }}
          render={({ field }) => (
            <TextField
              {...field}
              label={counterpartyLabel}
              fullWidth
              margin="normal"
              required
              error={!!errors.counterparty}
              helperText={errors.counterparty ? t("cheques:validationNameRequired") : undefined}
            />
          )}
        />

        <Controller
          name="amount"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
              label={t("transactions:amountLabel")}
              fullWidth
              margin="normal"
              required
              error={showInvalidAmount || showZeroAmount}
              helperText={
                showInvalidAmount
                  ? t("transactions:invalidAmount")
                  : showZeroAmount
                    ? t("transactions:amountMustBePositive")
                    : undefined
              }
              slotProps={{
                htmlInput: { dir: "ltr", inputMode: "decimal" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <bdi>{watchedCurrency}</bdi>
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}
        />

        <Typography variant="body2" sx={{ mt: 2 }}>
          {t("accounts:currencyFieldLabel")}
        </Typography>
        <Controller
          name="currency"
          control={control}
          render={({ field }) => (
            <Select {...field} fullWidth>
              {CURRENCY_OPTIONS.map((opt) => (
                <MenuItem key={opt.code} value={opt.code}>
                  {t(opt.labelKey)}
                </MenuItem>
              ))}
            </Select>
          )}
        />

        <Box sx={{ mt: 2, mb: 1 }}>
          <Typography
            variant="body2"
            component="label"
            htmlFor="cheque-due-date-input"
            sx={{ display: "block", mb: 0.5 }}
          >
            {t("cheques:fieldDueDate")}
          </Typography>
          <Controller
            name="due_date"
            control={control}
            render={({ field }) => (
              <DatePicker
                id="cheque-due-date-input"
                aria-label={t("cheques:fieldDueDate")}
                calendar={calendar}
                locale={dateLocale}
                value={field.value}
                onChange={(d: DateObject | null) => field.onChange(d)}
                containerStyle={{ width: "100%" }}
                style={{ width: "100%", height: "40px", padding: "8px" }}
              />
            )}
          />
        </Box>

        <Controller
          name="linked_account"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              select
              label={t("cheques:fieldLinkedAccount")}
              fullWidth
              margin="normal"
              required={accountRequired}
            >
              {accountOptions.map((a) => (
                <MenuItem key={a.id} value={a.id}>
                  {accountLabel(a)}
                </MenuItem>
              ))}
            </TextField>
          )}
        />

        <Controller
          name="cheque_number"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("cheques:fieldChequeNumber")}
              fullWidth
              margin="normal"
              slotProps={{ htmlInput: { dir: "ltr" } }}
            />
          )}
        />

        <Controller
          name="bank_name"
          control={control}
          render={({ field }) => (
            <TextField {...field} label={t("cheques:fieldBankName")} fullWidth margin="normal" />
          )}
        />

        <Controller
          name="note"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              label={t("transactions:noteLabel")}
              fullWidth
              margin="normal"
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          )}
        />

        {/* D-08 inline Attachments section (no payload field). Create -> staged
            uploader; edit -> gallery + immediate uploader for the saved cheque. */}
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle2" component="h3" gutterBottom>
            {t("attachments:sectionHeading")}
          </Typography>
          {isEditMode && attachmentTarget ? (
            <Stack spacing={2}>
              <AttachmentGallery target={attachmentTarget} onRequestDelete={setPendingDelete} />
              <AttachmentUploader
                mode="immediate"
                target={attachmentTarget}
                onError={(key) => notifyAttach(t(`attachments:${key}`), "error")}
              />
            </Stack>
          ) : (
            <AttachmentUploader
              ref={uploaderRef}
              mode="staged"
              onError={(key) => {
                uploadErrorRef.current = true;
                notifyAttach(t(`attachments:${key}`), "error");
              }}
            />
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("accounts:cancelButton")}</Button>
        <Button variant="contained" onClick={onSubmit} disabled={primaryDisabled}>
          {isEditMode ? t("transactions:saveChanges") : t("cheques:addCheque")}
        </Button>
      </DialogActions>
    </Dialog>

      <DeleteAttachmentConfirm
        open={pendingDelete != null}
        attachment={pendingDelete}
        target={attachmentTarget ?? { type: "cheque", id: 0 }}
        onClose={() => setPendingDelete(null)}
        onDeleted={() => {
          setPendingDelete(null);
          notifyAttach(t("attachments:deleteSuccess"), "success");
        }}
        onError={(key) => {
          setPendingDelete(null);
          notifyAttach(t(`attachments:${key}`), "error");
        }}
      />

      <Snackbar open={attachToast.open} autoHideDuration={5000} onClose={closeAttachToast}>
        <Alert severity={attachToast.severity} onClose={closeAttachToast}>
          {attachToast.message}
        </Alert>
      </Snackbar>
    </>
  );
}
