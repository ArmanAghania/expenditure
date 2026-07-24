import { useEffect, useState } from "react";
import { Box, Card, CardContent, CircularProgress, Typography, Link } from "@mui/material";
// Icon export verified in-container before import (project idiom): the un-suffixed
// mail glyph does NOT export in @mui/icons-material 9.2.0; the *Outlined variant does.
import MarkEmailReadOutlined from "@mui/icons-material/MarkEmailReadOutlined";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useParams } from "react-router";
import { allauthVerifyEmail } from "../../lib/api/allauthClient";
import { Masthead } from "../../components/almanac";

type Status = "verifying" | "success" | "error";

/**
 * VerifyEmailPage (UISC-04) — the public `/verify-email/:key` landing that closes a
 * real route gap: the backend already emails a link to `{FRONTEND_URL}/verify-email/{key}`
 * (allauth `HEADLESS_FRONTEND_URLS.account_confirm_email`), but the frontend had no route,
 * so the link dead-ended. On mount it POSTs the emailed key to allauth's existing verify
 * endpoint via `allauthVerifyEmail` (CSRF-primed, no second CSRF path), showing a verifying
 * spinner then a success (turq Log-in CTA) or failure (back-to-login) state. Public — NOT
 * wrapped in ProtectedRoute; reads no privileged data and holds no client-side trust in the
 * key (an invalid/expired key resolves `{ ok: false }` → the verifyError state). Both themes,
 * RTL-correct via the inherited palette/logical layout.
 */
export function VerifyEmailPage() {
  const { t } = useTranslation(["auth", "common"]);
  const { key } = useParams();
  const [status, setStatus] = useState<Status>("verifying");

  useEffect(() => {
    let live = true;
    allauthVerifyEmail(key ?? "").then((r) => {
      if (live) setStatus(r.ok ? "success" : "error");
    });
    return () => {
      live = false;
    };
  }, [key]);

  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8, px: 2 }}>
      <Card sx={{ maxWidth: 440, width: "100%" }}>
        <CardContent>
          <Box sx={{ mb: 2 }}>
            <Masthead title={t("auth:verifyHeading")} />
          </Box>

          {status === "verifying" && (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress aria-label={t("auth:verifying")} />
            </Box>
          )}

          {status === "success" && (
            <Box sx={{ textAlign: "center", py: 2 }}>
              <MarkEmailReadOutlined color="primary" sx={{ fontSize: 48, mb: 1 }} aria-hidden />
              <Typography variant="body1" sx={{ mb: 2 }}>
                {t("auth:verifySuccess")}
              </Typography>
              {/* Primary CTA = turq (MUI Link default color is `primary`, which is turq). */}
              <Link component={RouterLink} to="/login" variant="button" underline="hover">
                {t("auth:loginCta")}
              </Link>
            </Box>
          )}

          {status === "error" && (
            <Box sx={{ textAlign: "center", py: 2 }}>
              <Typography variant="body1" sx={{ mb: 2 }}>
                {t("auth:verifyError")}
              </Typography>
              <Link component={RouterLink} to="/login" underline="hover">
                {t("auth:loginCta")}
              </Link>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
