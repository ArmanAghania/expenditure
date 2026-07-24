import { useEffect, useState } from "react";
import {
  Backdrop,
  Box,
  CircularProgress,
  Dialog,
  IconButton,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import BrokenImageIcon from "@mui/icons-material/BrokenImage";
import { useTranslation } from "react-i18next";
import { useLocale } from "../locale/LocaleProvider";
import { toPersianDigits } from "../../lib/date/persianDigits";
import type { Attachment } from "../../lib/api/useAttachments";
import { useResponsiveDialogProps } from "../../lib/ui/useResponsiveDialogProps";

type Props = {
  open: boolean;
  images: Attachment[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
};

// Full-viewport presigned image viewer built from stock MUI Dialog/Backdrop — no
// lightbox dependency. This is a PRESENTATIONAL component: it renders
// `current.file_url` from the gallery's `useAttachmentsQuery` cache and does NOT
// re-fetch per shown image. Freshness therefore rides on the gallery query — the
// presigned URLs are as recent as its last fetch (react-query refetch on
// mount/invalidation), and D-11's short expiry (querystring_expire=600s) means a
// dialog left open well past that window can see a URL expire on navigate. That
// case degrades gracefully to the reopen-to-refresh error below (onError ->
// loadError), rather than being treated as a durable link.
export function AttachmentLightbox({ open, images, index, onIndexChange, onClose }: Props) {
  const { t } = useTranslation(["attachments", "common"]);
  const dialogProps = useResponsiveDialogProps();
  const { locale } = useLocale();
  const theme = useTheme();
  const rtl = theme.direction === "rtl";
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const current = images[index];

  // Reset the load/error state whenever the shown image (its cached presigned
  // URL) changes, so a prior image's error/spinner does not bleed across a
  // navigate.
  useEffect(() => {
    setLoading(true);
    setFailed(false);
  }, [current?.file_url]);

  if (!current) return null;

  const hasMultiple = images.length > 1;
  const goPrev = () => index > 0 && onIndexChange(index - 1);
  const goNext = () => index < images.length - 1 && onIndexChange(index + 1);

  // Keyboard maps to VISUAL direction: ArrowLeft = the leftward image. Under RTL
  // the visually-left image is the logical NEXT one, so the mapping flips.
  const leftAction = rtl ? goNext : goPrev;
  const rightAction = rtl ? goPrev : goNext;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") leftAction();
    else if (e.key === "ArrowRight") rightAction();
  };

  const currentNum = locale === "fa" ? toPersianDigits(index + 1) : String(index + 1);
  const totalNum = locale === "fa" ? toPersianDigits(images.length) : String(images.length);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      onKeyDown={onKeyDown}
      {...dialogProps}
      fullScreen
      slots={{ backdrop: Backdrop }}
      slotProps={{
        backdrop: { sx: { bgcolor: "rgba(0,0,0,0.85)" } },
        paper: { sx: { bgcolor: "transparent", boxShadow: "none" } },
      }}
    >
      <Box
        sx={{
          position: "relative",
          width: "100vw",
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* Close — top inline-end (logical corner, mirrors under RTL). */}
        <IconButton
          aria-label={t("attachments:lightboxClose")}
          onClick={onClose}
          sx={{ position: "absolute", top: 32, insetInlineEnd: 32, color: "common.white" }}
        >
          <CloseIcon />
        </IconButton>

        {loading && !failed && (
          <CircularProgress sx={{ position: "absolute", color: "common.white" }} />
        )}

        {failed ? (
          <Stack spacing={1} sx={{ alignItems: "center", color: "common.white" }}>
            <BrokenImageIcon sx={{ fontSize: 48 }} />
            <Typography variant="body2">{t("attachments:loadError")}</Typography>
          </Stack>
        ) : (
          <Box
            component="img"
            src={current.file_url}
            alt={current.original_filename}
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
            sx={{
              maxWidth: "90vw",
              maxHeight: "90vh",
              objectFit: "contain",
              // Kept fully in the layout/a11y tree while decoding (the spinner
              // overlays it); display:none / visibility:hidden would drop it from
              // the accessibility tree. Fade in on load instead.
              opacity: loading ? 0 : 1,
              transition: "opacity 120ms",
            }}
          />
        )}

        {hasMultiple && (
          <>
            {/* Directional chevrons: the glyph mirrors under RTL, but each button
                is bound to a fixed LOGICAL prev/next action. */}
            <IconButton
              aria-label={t("attachments:lightboxPrevious")}
              onClick={goPrev}
              disabled={index === 0}
              sx={{ position: "absolute", insetInlineStart: 32, color: "common.white" }}
            >
              {rtl ? <ChevronRightIcon /> : <ChevronLeftIcon />}
            </IconButton>
            <IconButton
              aria-label={t("attachments:lightboxNext")}
              onClick={goNext}
              disabled={index === images.length - 1}
              sx={{ position: "absolute", insetInlineEnd: 32, bottom: 32, color: "common.white" }}
            >
              {rtl ? <ChevronLeftIcon /> : <ChevronRightIcon />}
            </IconButton>
            <Typography
              variant="body2"
              sx={{ position: "absolute", bottom: 32, color: "common.white" }}
            >
              {t("attachments:lightboxCounter", { current: currentNum, total: totalNum })}
            </Typography>
          </>
        )}
      </Box>
    </Dialog>
  );
}
