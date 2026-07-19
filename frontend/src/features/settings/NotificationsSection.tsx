import { useEffect, useState } from "react";
import {
  Paper,
  Typography,
  Box,
  Stack,
  Switch,
  FormControlLabel,
  FormGroup,
  TextField,
  InputAdornment,
  Chip,
  Button,
  CircularProgress,
  Snackbar,
  Alert,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import { Controller, type Control } from "react-hook-form";
import { toEnglishDigits } from "../../lib/date/persianDigits";
import { useNotificationPreferencesQuery } from "../../lib/api/useNotificationPreferences";
import {
  useTelegramStatus,
  useCreateTelegramLinkCode,
  useUnlinkTelegram,
  useSendTestNotification,
} from "../../lib/api/useNotifications";
import type { ApiMutationError } from "../../lib/api/client";

// The three channel toggles + the lead-time field are RHF fields owned by the
// PAGE form (05-UI-SPEC §2 form-membership rule) -- they are saved by the
// page's single dirty-gated Save button. Connect/Unlink/Send-test are immediate
// actions that live OUTSIDE the form and never trip its dirty state.
export type SettingsFormValues = {
  calendar_pref: "jalali" | "gregorian";
  default_currency: "IRR" | "USD" | "EUR" | "XAU";
  gamification_enabled: boolean;
  in_app_enabled: boolean;
  email_enabled: boolean;
  telegram_enabled: boolean;
  lead_time_days: string; // numeric text field; serialized to a number on submit
};

type SnackbarState = { open: boolean; severity: "success" | "error"; message: string };

// Whole number 0-30 (mirrors the backend validator, 05-UI-SPEC §2b). The field
// value is a normalized ASCII-digit string, so validate on the string.
function isLeadTimeValid(value: string): boolean {
  if (!/^\d+$/.test(value)) return false;
  const n = Number(value);
  return n >= 0 && n <= 30;
}

export function NotificationsSection({
  control,
  formDirty,
}: {
  control: Control<SettingsFormValues>;
  formDirty: boolean;
}) {
  const { t } = useTranslation(["notifications", "common"]);

  // "Saved prefs" for the disabled logic + mismatch warning = the QUERY data
  // (server truth), NOT the live form values (05-UI-SPEC §2d).
  const { data: prefs } = useNotificationPreferencesQuery();

  const [waiting, setWaiting] = useState(false);
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    severity: "success",
    message: "",
  });
  const showSnackbar = (severity: "success" | "error", message: string) =>
    setSnackbar({ open: true, severity, message });

  // Poll every 5s only while waiting for the user to tap Start in Telegram.
  const { data: status } = useTelegramStatus({ refetchInterval: waiting ? 5000 : false });
  const createLinkCode = useCreateTelegramLinkCode();
  const unlink = useUnlinkTelegram();
  const sendTest = useSendTestNotification();

  const configured = status?.configured ?? false;
  const linked = status?.linked ?? false;

  // When the poller claims the code (linked flips true), confirm + stop polling.
  useEffect(() => {
    if (waiting && linked) {
      setWaiting(false);
      showSnackbar("success", t("notifications:linkedFeedback"));
    }
  }, [waiting, linked, t]);

  const handleConnect = async () => {
    try {
      const { deep_link } = await createLinkCode.mutateAsync();
      // T-05-23: noopener defeats tab-nabbing; the URL is server-built.
      window.open(deep_link, "_blank", "noopener");
      setWaiting(true);
    } catch {
      showSnackbar("error", t("common:genericError"));
    }
  };

  const handleUnlink = async () => {
    // No confirmation -- reversible via Connect (house reversible-by-default rule).
    try {
      await unlink.mutateAsync();
      showSnackbar("success", t("notifications:unlinkedFeedback"));
    } catch {
      showSnackbar("error", t("common:genericError"));
    }
  };

  const allSavedChannelsOff =
    !!prefs && !prefs.in_app_enabled && !prefs.email_enabled && !prefs.telegram_enabled;
  const testDisabled = formDirty || allSavedChannelsOff || sendTest.isPending;
  // Dirty takes precedence over the no-channels caption (05-UI-SPEC §2d).
  const testCaption = formDirty
    ? t("notifications:testDisabledDirty")
    : allSavedChannelsOff
      ? t("notifications:testDisabledNoChannels")
      : null;

  const handleTest = async () => {
    try {
      await sendTest.mutateAsync();
      showSnackbar("success", t("notifications:testSentFeedback"));
    } catch (err) {
      const httpStatus = (err as ApiMutationError).status;
      showSnackbar(
        "error",
        httpStatus === 429 ? t("notifications:testRateLimited") : t("notifications:testError"),
      );
    }
  };

  // Advisory (not an error): saved prefs enable Telegram but it isn't linked.
  const showMismatchWarning = !!prefs?.telegram_enabled && configured && !linked;

  return (
    <Paper sx={{ p: 3, mb: 2 }}>
      <Typography variant="h6" gutterBottom>
        {t("notifications:sectionHeading")}
      </Typography>

      <FormGroup>
        <Controller
          name="in_app_enabled"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Switch checked={field.value} onChange={field.onChange} />}
              label={t("notifications:toggleInApp")}
            />
          )}
        />
        <Controller
          name="email_enabled"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Switch checked={field.value} onChange={field.onChange} />}
              label={t("notifications:toggleEmail")}
            />
          )}
        />
        <Controller
          name="telegram_enabled"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={
                <Switch checked={field.value} onChange={field.onChange} disabled={!configured} />
              }
              label={t("notifications:toggleTelegram")}
            />
          )}
        />
      </FormGroup>

      {/* Telegram linking sub-block (05-UI-SPEC §2c) -- four exact states. */}
      <Box sx={{ pl: 4, mt: 1, mb: 2 }}>
        {!configured ? (
          <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
            <Button variant="outlined" disabled>
              {t("notifications:connectButton")}
            </Button>
            <Typography variant="body2" color="text.secondary">
              {t("notifications:notConfiguredCaption")}
            </Typography>
          </Stack>
        ) : (
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Chip
                variant="outlined"
                color={linked ? "success" : "default"}
                label={linked ? t("notifications:chipLinked") : t("notifications:chipNotLinked")}
              />
              {linked ? (
                <Button variant="text" onClick={handleUnlink} disabled={unlink.isPending}>
                  {t("notifications:unlinkAction")}
                </Button>
              ) : (
                <Button
                  variant="outlined"
                  onClick={handleConnect}
                  disabled={createLinkCode.isPending || waiting}
                >
                  {t("notifications:connectButton")}
                </Button>
              )}
            </Stack>
            {waiting && (
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <CircularProgress size={16} />
                <Typography variant="body2" color="text.secondary">
                  {t("notifications:waitingCaption")}
                </Typography>
              </Stack>
            )}
            {showMismatchWarning && !waiting && (
              <Typography variant="body2" color="text.secondary">
                {t("notifications:onButUnlinkedWarning")}
              </Typography>
            )}
          </Stack>
        )}
      </Box>

      <Box sx={{ mb: 2 }}>
        <Controller
          name="lead_time_days"
          control={control}
          rules={{ required: true, validate: (v) => isLeadTimeValid(v) }}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              onChange={(e) => field.onChange(toEnglishDigits(e.target.value))}
              label={t("notifications:leadTimeLabel")}
              error={!!fieldState.error}
              helperText={
                fieldState.error
                  ? t("notifications:leadTimeValidation")
                  : t("notifications:leadTimeHelper")
              }
              sx={{ width: 120 }}
              slotProps={{
                htmlInput: { dir: "ltr", inputMode: "numeric" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      {t("notifications:leadTimeUnit")}
                    </InputAdornment>
                  ),
                },
              }}
            />
          )}
        />
      </Box>

      <Box>
        <Button variant="outlined" onClick={handleTest} disabled={testDisabled}>
          {t("notifications:testButton")}
        </Button>
        {testCaption && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {testCaption}
          </Typography>
        )}
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
      >
        <Alert severity={snackbar.severity}>{snackbar.message}</Alert>
      </Snackbar>
    </Paper>
  );
}
