import { useState, type FormEvent } from "react";
import { Box, Card, CardContent, TextField, Button, Link, Alert, Snackbar } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";
import { allauthLogin, getCsrfToken } from "../../lib/api/allauthClient";
import { useAuthStore } from "../../auth/authStore";
import { Masthead } from "../../components/almanac";

export function LoginPage() {
  const { t } = useTranslation(["auth", "common"]);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [resending, setResending] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; severity: "success" | "error" }>({
    open: false,
    severity: "success",
  });
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnverified(false);
    setSubmitting(true);
    try {
      const loginResult = await allauthLogin(email, password);
      if (!loginResult.ok) {
        // FIX-01: split the failure into three reason states. An unverified
        // email (correct password, account stuck in the verify_email pending
        // stage) gets a distinct warning Alert + inline Resend; the user
        // stays on the page. Wrong credentials keep the existing garnet error
        // Alert; a network failure gets the generic copy.
        if (loginResult.reason === "unverified-email") {
          setUnverified(true);
        } else {
          setError(loginResult.reason === "network" ? t("common:genericError") : t("auth:authError"));
        }
        return;
      }
      // Session login succeeded -- mint the JWT pair via Phase 1's bridge
      // view. Deliberately NOT apiFetch() (Plan 02-05's Bearer-token
      // client): IssueJWTFromSessionView uses DRF's SessionAuthentication,
      // which enforces Django's CSRF check via enforce_csrf(request) on
      // every session-authenticated POST, and apiFetch() never attaches an
      // X-CSRFToken header (it's a pure Bearer-token client, by design).
      // Using apiFetch() here 403s on every real login -- the bug this
      // revision fixes. This is the ONE call in the app that bridges a
      // session into a bearer token, so it gets its own direct fetch with
      // the same X-CSRFToken header the preceding allauthLogin() call used.
      const tokenRes = await fetch("/api/auth/token/", {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRFToken": getCsrfToken() ?? "" },
      });
      if (!tokenRes.ok) {
        setError(t("common:genericError"));
        return;
      }
      const { access } = await tokenRes.json();
      useAuthStore.getState().setAuthenticated(access);
      navigate("/settings");
    } catch {
      setError(t("common:genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const onResend = async () => {
    // Resend = re-call allauthLogin with the credentials already in state:
    // allauth auto-sends the verification email at login. No backend change,
    // no dedicated resend endpoint. The button is disabled while in flight.
    setResending(true);
    try {
      const r = await allauthLogin(email, password);
      // Success if the account authenticated (verified in the meantime) or is
      // still in the unverified pending stage (the resend was accepted).
      const ok = r.ok || r.reason === "unverified-email";
      setToast({ open: true, severity: ok ? "success" : "error" });
    } catch {
      setToast({ open: true, severity: "error" });
    } finally {
      setResending(false);
    }
  };

  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8, px: 2 }}>
      <Card sx={{ maxWidth: 440, width: "100%" }}>
        <CardContent>
          <Box sx={{ mb: 2 }}>
            <Masthead title={t("auth:loginHeading")} />
          </Box>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {unverified && (
            <Alert
              severity="warning"
              sx={{ mb: 2 }}
              action={
                <Button color="inherit" size="small" onClick={onResend} disabled={resending}>
                  {t("auth:resendVerification")}
                </Button>
              }
            >
              {t("auth:emailUnverified")}
            </Alert>
          )}
          <Box component="form" onSubmit={onSubmit} noValidate>
            <TextField
              fullWidth margin="normal" label={t("auth:emailLabel")} type="email"
              name="email" value={email} onChange={(e) => setEmail(e.target.value)} required
              slotProps={{ htmlInput: { dir: "ltr" } }}
            />
            <TextField
              fullWidth margin="normal" label={t("auth:passwordLabel")} type="password"
              name="password" value={password} onChange={(e) => setPassword(e.target.value)} required
              slotProps={{ htmlInput: { dir: "ltr" } }}
            />
            <Button fullWidth type="submit" variant="contained" sx={{ mt: 2 }} disabled={submitting}>
              {t("auth:loginCta")}
            </Button>
          </Box>
          <Box sx={{ mt: 2 }}>
            <Link component={RouterLink} to="/signup">{t("auth:loginToSignupLink")}</Link>
          </Box>
        </CardContent>
      </Card>
      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast((s) => ({ ...s, open: false }))}
      >
        <Alert severity={toast.severity}>
          {toast.severity === "success" ? t("auth:resendSuccess") : t("auth:resendError")}
        </Alert>
      </Snackbar>
    </Box>
  );
}
