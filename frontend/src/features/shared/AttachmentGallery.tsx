import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Box,
  ButtonBase,
  CircularProgress,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import {
  useAttachmentsQuery,
  type Attachment,
  type AttachmentTarget,
} from "../../lib/api/useAttachments";
import { AttachmentLightbox } from "./AttachmentLightbox";

type Props = {
  target: AttachmentTarget;
  onRequestDelete: (a: Attachment) => void;
};

const TILE = 96;

function isPdf(a: Attachment): boolean {
  return a.content_type === "application/pdf";
}

function isImage(a: Attachment): boolean {
  return a.content_type.startsWith("image/");
}

// The per-record thumbnail grid (D-07/D-10). Images render a 96px thumbnail that
// opens the presigned lightbox; PDFs render a neutral glyph tile that opens the
// presigned file_url in a NEW browser tab (never the lightbox — a PDF isn't an
// <img>). Each tile carries a neutral delete affordance at the logical top
// inline-end corner that only EMITS onRequestDelete; the confirm lives in 07-06.
export function AttachmentGallery({ target, onRequestDelete }: Props) {
  const { t } = useTranslation(["attachments", "common"]);
  const { data, isLoading, isError } = useAttachmentsQuery(target);

  // Only images are lightbox-navigable; PDFs open in a tab. The lightbox index
  // addresses THIS image subset, so navigation skips PDFs cleanly.
  const attachments = useMemo(() => data ?? [], [data]);
  const images = useMemo(() => attachments.filter(isImage), [attachments]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  if (isLoading) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress />
      </Stack>
    );
  }

  if (isError) {
    return <Alert severity="error">{t("attachments:galleryError")}</Alert>;
  }

  if (attachments.length === 0) {
    return (
      <Stack spacing={1} sx={{ alignItems: "center", py: 4, color: "text.secondary" }}>
        <AttachFileIcon />
        <Typography variant="body2">{t("attachments:galleryEmpty")}</Typography>
      </Stack>
    );
  }

  const openImage = (a: Attachment) => {
    const idx = images.findIndex((img) => img.id === a.id);
    setLightboxIndex(idx < 0 ? 0 : idx);
    setLightboxOpen(true);
  };

  const handleTileClick = (a: Attachment) => {
    if (isPdf(a)) {
      // D-10: a PDF opens on the SeaweedFS origin in a separate tab (no app-cookie
      // access), never inline in the app-origin lightbox.
      window.open(a.file_url, "_blank", "noopener");
      return;
    }
    openImage(a);
  };

  return (
    <>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        {attachments.map((a) => (
          <Box key={a.id} sx={{ position: "relative", width: TILE, height: TILE }}>
            <ButtonBase
              aria-label={a.original_filename}
              onClick={() => handleTileClick(a)}
              sx={{
                width: TILE,
                height: TILE,
                borderRadius: 1,
                overflow: "hidden",
                bgcolor: "grey.100",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {isPdf(a) || !a.thumbnail_url ? (
                <Stack spacing={0.5} sx={{ alignItems: "center", color: "text.secondary", px: 0.5 }}>
                  <PictureAsPdfIcon />
                  <Typography
                    variant="caption"
                    sx={{ textAlign: "center", lineHeight: 1.1 }}
                  >
                    {t("attachments:pdfHint")}
                  </Typography>
                </Stack>
              ) : (
                <Box
                  component="img"
                  src={a.thumbnail_url}
                  alt={a.original_filename}
                  sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              )}
            </ButtonBase>

            {/* Neutral delete affordance — logical top inline-end (mirrors under
                RTL). Emits only; the destructive confirm lives in 07-06. */}
            <IconButton
              size="small"
              aria-label={t("attachments:galleryDeleteLabel")}
              onClick={() => onRequestDelete(a)}
              sx={{
                position: "absolute",
                top: 2,
                insetInlineEnd: 2,
                bgcolor: "rgba(255,255,255,0.85)",
                color: "text.secondary",
                "&:hover": { bgcolor: "rgba(255,255,255,0.95)" },
              }}
            >
              <DeleteOutlinedIcon fontSize="small" />
            </IconButton>
          </Box>
        ))}
      </Box>

      <AttachmentLightbox
        open={lightboxOpen}
        images={images}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}
