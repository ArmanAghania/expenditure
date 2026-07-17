import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Box, ButtonBase, CircularProgress, IconButton } from "@mui/material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import BrokenImageIcon from "@mui/icons-material/BrokenImage";
import { type AttachmentTarget } from "../../lib/api/useAttachments";
import { useLocale } from "../locale/LocaleProvider";
import { toPersianDigits } from "../../lib/date/persianDigits";
import { AttachmentsDialog } from "./AttachmentsDialog";

// The per-row summary embedded on each Transaction/Cheque list row (07-04).
type AttachmentSummary = {
  id: number;
  thumbnail_url: string | null;
  content_type: string;
};

type Props = {
  target: AttachmentTarget;
  summary: AttachmentSummary[];
  subtitle?: string;
};

const SIZE = 40;

function isPdf(a: AttachmentSummary): boolean {
  return a.content_type === "application/pdf";
}

// D-09: the list-row indicator + post-hoc entry point. It is derived purely from
// the row's already-loaded `summary` (it does NOT fetch): 0 -> an accent attach
// icon-button ("Add a receipt"), 1 -> a 40px thumbnail (or a neutral PDF tile),
// >1 -> a neutral AttachFile paperclip with a Badge count. Every variant is
// neutral (text.secondary, no semantic color, Note 3) and, on click, opens the
// shared AttachmentsDialog for this exact target (a no-attachment row opens
// straight into its uploader, D-08). The single-thumbnail variant renders the
// four distinct D-09 states: loading (grey placeholder + spinner), error (a
// neutral BrokenImage, still clickable), empty (the attach button), populated.
export function AttachmentIndicator({ target, summary, subtitle }: Props) {
  const { t } = useTranslation(["attachments", "common"]);
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const count = summary.length;
  const countLabel = t("attachments:count", { count });
  const badgeContent = locale === "fa" ? toPersianDigits(String(count)) : count;

  const openDialog = () => setOpen(true);

  let control;
  if (count === 0) {
    // Empty state: the accent "add a receipt without editing" affordance (D-08).
    control = (
      <IconButton
        color="primary"
        aria-label={t("attachments:addReceipt")}
        onClick={openDialog}
        sx={{ width: 44, height: 44 }}
      >
        <AttachFileIcon fontSize="small" />
      </IconButton>
    );
  } else if (count === 1) {
    const only = summary[0];
    control = (
      <ButtonBase
        aria-label={countLabel}
        onClick={openDialog}
        sx={{
          width: SIZE,
          height: SIZE,
          borderRadius: 1,
          overflow: "hidden",
          bgcolor: "grey.100",
          color: "text.secondary",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isPdf(only) || !only.thumbnail_url ? (
          <PictureAsPdfIcon data-testid="pdf-thumbnail" fontSize="small" />
        ) : imgError ? (
          <BrokenImageIcon data-testid="broken-thumbnail" fontSize="small" />
        ) : (
          <>
            {!imgLoaded && (
              <CircularProgress
                size={16}
                sx={{ position: "absolute", color: "text.secondary" }}
              />
            )}
            <Box
              component="img"
              src={only.thumbnail_url!}
              alt={t("attachments:count", { count: 1 })}
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgError(true)}
              sx={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
                opacity: imgLoaded ? 1 : 0,
              }}
            />
          </>
        )}
      </ButtonBase>
    );
  } else {
    // Several: a neutral paperclip badged with the count.
    control = (
      <ButtonBase
        aria-label={countLabel}
        onClick={openDialog}
        sx={{ width: 44, height: 44, borderRadius: 1, color: "text.secondary" }}
      >
        <Badge badgeContent={badgeContent} color="default">
          <AttachFileIcon fontSize="small" />
        </Badge>
      </ButtonBase>
    );
  }

  return (
    <>
      {control}
      <AttachmentsDialog
        open={open}
        onClose={() => setOpen(false)}
        target={target}
        subtitle={subtitle}
      />
    </>
  );
}
