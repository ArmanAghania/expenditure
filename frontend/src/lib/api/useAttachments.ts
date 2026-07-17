import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { apiFetch, apiMutationError } from "./client";

// Re-exported so the attachment components can inspect err.status / err.body
// (e.g. a 400 "unsupported_type" from the server content-sniff, or a 413) off
// the same module they consume.
export type { ApiMutationError } from "./client";

// The Attachment wire shape returned by the 07-04 API. file_url/thumbnail_url
// are short-lived presigned SeaweedFS URLs (D-11) minted after an owner check;
// each attachment links to EXACTLY ONE of transaction/cheque (the other null).
export type Attachment = {
  id: number;
  transaction: number | null;
  cheque: number | null;
  file_url: string;
  thumbnail_url: string | null;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
};

// The lightweight per-row summary embedded on each Transaction/Cheque LIST row
// by the 07-04 serializers (deliberately NO file_url — the row indicator only
// needs the thumbnail + count). Consumed by AttachmentIndicator (D-09).
export type AttachmentSummary = {
  id: number;
  thumbnail_url: string | null;
  content_type: string;
};

// The host record an attachment hangs off. The `type` discriminator drives both
// the FormData field name (transaction|cheque) and the invalidation set below,
// so a single implementation serves the Transactions and Cheques surfaces
// (the MarkCashedPaidDialog shared-cross-surface model).
export type AttachmentTarget = {
  type: "transaction" | "cheque";
  id: number;
};

export type UploadAttachmentPayload = {
  target: AttachmentTarget;
  file: File;
};

export type DeleteAttachmentPayload = {
  id: number;
  target: AttachmentTarget;
};

const ATTACHMENTS_PATH = "/api/attachments/";

// The host record's list key -- ["transactions"] for a transaction target,
// ["cheques"] for a cheque target -- so the list-row indicator (D-09) refreshes.
function hostListKey(target: AttachmentTarget): [string] {
  return [target.type === "transaction" ? "transactions" : "cheques"];
}

// The per-record gallery key: ["attachments", type, id].
function targetKey(target: AttachmentTarget): [string, AttachmentTarget["type"], number] {
  return ["attachments", target.type, target.id];
}

// Every attachment mutation moves BOTH the per-record gallery AND the host
// list-row indicator, so both keys must be invalidated together. Shared helper
// "so the set cannot drift" (Phase-4 Pitfall 8 discipline).
function invalidateAttachmentTarget(queryClient: QueryClient, target: AttachmentTarget) {
  queryClient.invalidateQueries({ queryKey: hostListKey(target) });
  queryClient.invalidateQueries({ queryKey: targetKey(target) });
}

export function useAttachmentsQuery(target: AttachmentTarget) {
  return useQuery({
    queryKey: targetKey(target),
    queryFn: async (): Promise<Attachment[]> => {
      // Filter by the target's own field; DRF may paginate, so follow `next`
      // until exhausted (useChequesQuery analog) -- no rows dropped past page 1.
      const field = target.type === "transaction" ? "transaction" : "cheque";
      const all: Attachment[] = [];
      let url: string | null = `${ATTACHMENTS_PATH}?${field}=${target.id}`;
      while (url) {
        const res = await apiFetch(url);
        if (!res.ok) throw await apiMutationError("Failed to load attachments", res);
        const data = await res.json();
        all.push(...data.results);
        url = data.next;
      }
      return all;
    },
  });
}

export function useUploadAttachment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ target, file }: UploadAttachmentPayload): Promise<Attachment> => {
      // A multipart FormData body -- apiFetch's FormData guard leaves the
      // request content type unset so the browser stamps the multipart boundary
      // itself (07-02 client.ts fix). NEVER set a content-type header here.
      const fd = new FormData();
      fd.append("file", file);
      fd.append(target.type === "transaction" ? "transaction" : "cheque", String(target.id));
      const res = await apiFetch(ATTACHMENTS_PATH, { method: "POST", body: fd });
      if (!res.ok) throw await apiMutationError("Failed to upload attachment", res);
      return res.json();
    },
    onSuccess: (_data, { target }) => invalidateAttachmentTarget(queryClient, target),
  });
}

export function useDeleteAttachment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id }: DeleteAttachmentPayload): Promise<void> => {
      const res = await apiFetch(`${ATTACHMENTS_PATH}${id}/`, { method: "DELETE" });
      if (!res.ok) throw await apiMutationError("Failed to delete attachment", res);
    },
    onSuccess: (_data, { target }) => invalidateAttachmentTarget(queryClient, target),
  });
}
