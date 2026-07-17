import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Box, LinearProgress, Link, Stack, Typography } from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloseIcon from "@mui/icons-material/Close";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import IconButton from "@mui/material/IconButton";
import { useLocale } from "../locale/LocaleProvider";
import { toPersianDigits } from "../../lib/date/persianDigits";
import {
  useUploadAttachment,
  type AttachmentTarget,
} from "../../lib/api/useAttachments";

// The native picker's accept string (kept verbatim in one place — the client
// pre-validation below is the authoritative gate; the server re-sniffs by bytes).
const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

// The allow-list the client fast-fails against. Extensions cover HEIC/HEIF whose
// browser MIME is often blank; PDFs sniff-checked authoritatively server-side.
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);
const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif", "pdf"]);

type QueueStatus = "staged" | "uploading" | "converting" | "done" | "error";

type QueueRow = {
  key: string;
  file: File;
  status: QueueStatus;
  isHeic: boolean;
  isPdf: boolean;
};

type RejectedRow = {
  key: string;
  filename: string;
  reason: "tooLarge" | "unsupported";
};

export type AttachmentUploaderHandle = {
  // The host (07-07 add-dialog) calls this after the parent record saves, so the
  // client-staged files upload against the freshly-minted target id.
  uploadStaged: (target: AttachmentTarget) => Promise<void>;
  hasStagedFiles: () => boolean;
};

type Props = {
  mode: "staged" | "immediate";
  target?: AttachmentTarget;
  onError?: (key: string) => void;
};

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function isHeicFile(file: File): boolean {
  const ext = extensionOf(file.name);
  return file.type === "image/heic" || file.type === "image/heif" || ext === "heic" || ext === "heif";
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || extensionOf(file.name) === "pdf";
}

// A plain human-readable byte size — deliberately NOT routed through the money
// formatter (a file size is a quantity, not currency; never grouped/signed).
// The numeric run localizes to Persian digits in fa; the unit stays a Latin token.
function formatFileSize(bytes: number, locale: string): { value: string; unit: string } {
  let value: string;
  let unit: string;
  if (bytes >= 1024 * 1024) {
    value = (bytes / (1024 * 1024)).toFixed(1);
    unit = "MB";
  } else if (bytes >= 1024) {
    value = Math.round(bytes / 1024).toString();
    unit = "KB";
  } else {
    value = bytes.toString();
    unit = "B";
  }
  return { value: locale === "fa" ? toPersianDigits(value) : value, unit };
}

let rowSeq = 0;
function nextKey(): string {
  rowSeq += 1;
  return `att-${rowSeq}-${Date.now()}`;
}

export const AttachmentUploader = forwardRef<AttachmentUploaderHandle, Props>(
  function AttachmentUploader({ mode, target, onError }, ref) {
    const { t } = useTranslation(["attachments", "common"]);
    const { locale } = useLocale();
    const upload = useUploadAttachment();
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragActive, setDragActive] = useState(false);
    const [rows, setRows] = useState<QueueRow[]>([]);
    const [rejected, setRejected] = useState<RejectedRow[]>([]);

    const setStatus = useCallback((key: string, status: QueueStatus) => {
      setRows((prev) => prev.map((r) => (r.key === key ? { ...r, status } : r)));
    }, []);

    // Send one row's bytes. HEIC shows a Converting… state while the server
    // re-encodes to JPEG; a failed send flips to the Retry-able Error state.
    const doUpload = useCallback(
      async (row: QueueRow, uploadTarget: AttachmentTarget) => {
        setStatus(row.key, "uploading");
        try {
          const pending = upload.mutateAsync({ target: uploadTarget, file: row.file });
          if (row.isHeic) setStatus(row.key, "converting");
          await pending;
          setStatus(row.key, "done");
        } catch {
          setStatus(row.key, "error");
          onError?.("uploadError");
        }
      },
      [upload, setStatus, onError],
    );

    const acceptFiles = useCallback(
      (fileList: FileList | File[]) => {
        const files = Array.from(fileList);
        const nextRows: QueueRow[] = [];
        const nextRejected: RejectedRow[] = [];
        for (const file of files) {
          if (file.size > MAX_BYTES) {
            nextRejected.push({ key: nextKey(), filename: file.name, reason: "tooLarge" });
            continue;
          }
          const ext = extensionOf(file.name);
          const typeOk = ALLOWED_MIME.has(file.type) || ALLOWED_EXT.has(ext);
          if (!typeOk) {
            nextRejected.push({ key: nextKey(), filename: file.name, reason: "unsupported" });
            continue;
          }
          nextRows.push({
            key: nextKey(),
            file,
            status: "staged",
            isHeic: isHeicFile(file),
            isPdf: isPdfFile(file),
          });
        }
        if (nextRejected.length) setRejected((prev) => [...prev, ...nextRejected]);
        if (nextRows.length) setRows((prev) => [...prev, ...nextRows]);
        // Immediate mode fires each accepted upload the moment it's picked.
        if (mode === "immediate" && target) {
          for (const row of nextRows) void doUpload(row, target);
        }
      },
      [mode, target, doUpload],
    );

    useImperativeHandle(
      ref,
      () => ({
        uploadStaged: async (uploadTarget: AttachmentTarget) => {
          const staged = rows.filter((r) => r.status === "staged" || r.status === "error");
          await Promise.all(staged.map((row) => doUpload(row, uploadTarget)));
        },
        hasStagedFiles: () => rows.some((r) => r.status === "staged"),
      }),
      [rows, doUpload],
    );

    const openPicker = () => inputRef.current?.click();

    const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files?.length) acceptFiles(e.target.files);
      e.target.value = "";
    };

    const onDrop = (e: React.DragEvent) => {
      e.preventDefault();
      setDragActive(false);
      if (e.dataTransfer.files?.length) acceptFiles(e.dataTransfer.files);
    };

    const removeRow = (key: string) => setRows((prev) => prev.filter((r) => r.key !== key));
    const dismissRejected = (key: string) =>
      setRejected((prev) => prev.filter((r) => r.key !== key));

    const statusLabel = (row: QueueRow): string => {
      switch (row.status) {
        case "uploading":
          return t("attachments:statusUploading");
        case "converting":
          return t("attachments:statusConverting");
        case "error":
          return t("attachments:statusFailed");
        default:
          return "";
      }
    };

    return (
      <Stack spacing={1}>
        {/* Drop zone — accent outline on drag-over, click anywhere to browse. */}
        <Box
          role="button"
          tabIndex={0}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragActive(false);
          }}
          onDrop={onDrop}
          sx={{
            p: 2,
            borderRadius: 1,
            border: "1px dashed",
            borderColor: dragActive ? "primary.main" : "grey.400",
            bgcolor: "background.paper",
            textAlign: "center",
            cursor: "pointer",
            outline: "none",
            "&:focus-visible": { borderColor: "primary.main" },
          }}
        >
          <CloudUploadIcon
            sx={{ color: dragActive ? "primary.main" : "text.secondary", fontSize: 32 }}
          />
          <Typography variant="body1">{t("attachments:dropzonePrompt")}</Typography>
          <Typography variant="body2" color="text.secondary">
            {t("attachments:acceptedHint")}
          </Typography>
        </Box>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          onChange={onInputChange}
          style={{ display: "none" }}
        />

        {/* Rejected (client pre-validation) rows — Destructive text, dismissible. */}
        {rejected.map((r) => (
          <Stack
            key={r.key}
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", p: 1, borderRadius: 1, bgcolor: "grey.100" }}
          >
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography variant="body2" color="error" noWrap>
                <bdi dir="ltr">{r.filename}</bdi>
              </Typography>
              <Typography variant="body2" color="error">
                {r.reason === "tooLarge"
                  ? t("attachments:validationTooLarge")
                  : t("attachments:validationUnsupported")}
              </Typography>
            </Box>
            <IconButton
              size="small"
              aria-label={t("common:cancel")}
              onClick={() => dismissRejected(r.key)}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        ))}

        {/* Accepted queue rows — per-file status + staged remove / error retry. */}
        {rows.map((row) => {
          const size = formatFileSize(row.file.size, locale);
          const label = statusLabel(row);
          const busy = row.status === "uploading" || row.status === "converting";
          return (
            <Box
              key={row.key}
              sx={{ p: 1, borderRadius: 1, bgcolor: "grey.100" }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                {row.isPdf ? (
                  <PictureAsPdfIcon sx={{ color: "text.secondary" }} />
                ) : (
                  <InsertDriveFileIcon sx={{ color: "text.secondary" }} />
                )}
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body2" noWrap>
                    <bdi dir="ltr">{row.file.name}</bdi>
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {size.value} <bdi>{size.unit}</bdi>
                  </Typography>
                </Box>
                {label && (
                  <Typography
                    variant="body2"
                    color={row.status === "error" ? "error" : "text.secondary"}
                  >
                    {label}
                  </Typography>
                )}
                {/* Inline Retry only in immediate mode, where a concrete `target`
                    exists. In staged mode the target id is not minted until the
                    parent record saves, so a per-row retry would be a no-op --
                    errored staged rows are re-sent by the parent's uploadStaged
                    on dialog re-submit instead (WR-05). */}
                {row.status === "error" && mode === "immediate" && (
                  <Link
                    component="button"
                    type="button"
                    color="primary"
                    onClick={() => target && doUpload(row, target)}
                  >
                    {t("attachments:retry")}
                  </Link>
                )}
                {row.status === "staged" && (
                  <IconButton
                    size="small"
                    aria-label={t("attachments:remove")}
                    onClick={() => removeRow(row.key)}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                )}
              </Stack>
              {busy && <LinearProgress sx={{ mt: 0.5 }} />}
            </Box>
          );
        })}
      </Stack>
    );
  },
);
