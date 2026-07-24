import { useState, type FormEvent } from "react";
import { Box, Card, CardContent, TextField, Button, Link, Alert } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";
import { allauthSignup } from "../../lib/api/allauthClient";
import { Masthead } from "../../components/almanac";

export function SignupPage() {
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
      const result = await allauthSignup(email, password);
      if (!result.ok) {
        setError(result.reason === "network" ? t("common:genericError") : t("auth:signupError"));
        return;
      }
      // Account created. ACCOUNT_EMAIL_VERIFICATION="mandatory" means the
      // session usually isn't immediately fully authenticated -- Phase 2's
      // UI-SPEC defines no dedicated "check your email" screen (that flow
      // belongs to Phase 1's AUTH-01 scope), so the user lands back on
      // /login and signs in for real once verified.
      navigate("/login");
    } catch {
      setError(t("common:genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8, px: 2 }}>
      <Card sx={{ maxWidth: 440, width: "100%" }}>
        <CardContent>
          <Box sx={{ mb: 2 }}>
            <Masthead title={t("auth:signupHeading")} />
          </Box>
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
              {t("auth:signupCta")}
            </Button>
          </Box>
          <Box sx={{ mt: 2 }}>
            <Link component={RouterLink} to="/login">{t("auth:signupToLoginLink")}</Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
