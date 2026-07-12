import { Box, Card, CardContent, TextField, Button, Typography, Link } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";

export function SignupPage() {
  const { t } = useTranslation("auth");
  return (
    <Box sx={{ display: "flex", justifyContent: "center", pt: 8 }}>
      <Card sx={{ maxWidth: 440, width: "100%" }}>
        <CardContent>
          <Typography variant="h4" gutterBottom>{t("signupHeading")}</Typography>
          <TextField
            fullWidth margin="normal" label={t("emailLabel")} type="email" name="email"
            slotProps={{ htmlInput: { dir: "ltr" } }}
          />
          <TextField
            fullWidth margin="normal" label={t("passwordLabel")} type="password" name="password"
            slotProps={{ htmlInput: { dir: "ltr" } }}
          />
          <Button fullWidth variant="contained" sx={{ mt: 2 }}>{t("signupCta")}</Button>
          <Typography sx={{ mt: 2 }}>
            <Link component={RouterLink} to="/login">{t("signupToLoginLink")}</Link>
          </Typography>
        </CardContent>
      </Card>
    </Box>
  );
}
