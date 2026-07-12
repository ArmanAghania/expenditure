import { useState, type FormEvent } from "react";
import { Box, Card, CardContent, TextField, Button, Typography, Link, Alert } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";
import { allauthLogin, getCsrfToken } from "../../lib/api/allauthClient";
import { useAuthStore } from "../../auth/authStore";

export function LoginPage() {
  const { t } = useTranslation(["auth", "common"]);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loginResult = await allauthLogin(email, password);
      if (!loginResult.ok) {
        setError(loginResult.reason === "network" ? t("common:genericError") : t("auth:authError"));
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

  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8 }}>
      <Card sx={{ maxWidth: 440, width: "100%" }}>
        <CardContent>
          <Typography variant="h4" gutterBottom>{t("auth:loginHeading")}</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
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
          <Typography sx={{ mt: 2 }}>
            <Link component={RouterLink} to="/signup">{t("auth:loginToSignupLink")}</Link>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
