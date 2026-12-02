import { createId } from '@lots/common';
import {
  AttachmentValidationError,
  assertAttachmentAllowed,
  attachmentLimitsFromEnv,
  attachmentStorageKey,
  type AttachmentLimits,
  type ObjectStore,
} from '@lots/storage';
import {
  getAttachmentForTicket,
  insertAttachmentWithEventAndOutbox,
  markAttachmentReadyWithEventAndOutbox,
  withTransaction,
  type AttachmentRow,
  type SqlClient,
} from '@lots/tickets';

export type CreateAttachmentRequest = {
  filename?: string;
  mime_type?: string;
  size_bytes?: number;
  message_id?: string;
};

export async function withSignedDownloadUrls(
  store: ObjectStore | undefined,
  attachments: AttachmentRow[],
): Promise<AttachmentRow[]> {
  if (!store) return attachments;
  return Promise.all(
    attachments.map(async (att) => {
      if (att.status !== 'ready') return { ...att, download_url: null };
      try {
        const signed = await store.createDownloadUrl({
          key: att.storage_key,
          filename: att.filename,
        });
        return { ...att, download_url: signed.url };
      } catch {
        return { ...att, download_url: null };
      }
    }),
  );
}

export async function createAttachmentUpload(opts: {
  db: SqlClient;
  store: ObjectStore;
  ticketId: string;
  body: CreateAttachmentRequest;
  uploadedByType: 'agent' | 'integration' | 'customer';
  actorId: string;
  limits?: AttachmentLimits;
}): Promise<{ attachment_id: string; upload_url: string; expires_at: string }> {
  const filename = opts.body.filename?.trim();
  const mimeType = opts.body.mime_type?.trim();
  const sizeBytes = opts.body.size_bytes;
  if (!filename || !mimeType || sizeBytes === undefined) {
    throw new AttachmentValidationError('filename, mime_type and size_bytes are required');
  }

  assertAttachmentAllowed(
    { mime_type: mimeType, size_bytes: sizeBytes },
    opts.limits ?? attachmentLimitsFromEnv(),
  );

  const attachmentId = createId('att');
  const storageKey = attachmentStorageKey(opts.ticketId, attachmentId, filename);
  const signed = await opts.store.createUploadUrl({
    key: storageKey,
    contentType: mimeType,
    contentLength: sizeBytes,
  });

  await withTransaction(opts.db, async (tx) => {
    await insertAttachmentWithEventAndOutbox(tx, {
      id: attachmentId,
      ticket_id: opts.ticketId,
      message_id: opts.body.message_id ?? null,
      storage_key: storageKey,
      filename,
      mime_type: mimeType,
      size_bytes: sizeBytes,
      status: 'pending',
      uploaded_by_type: opts.uploadedByType,
      actor_id: opts.actorId,
    });
  });

  return {
    attachment_id: attachmentId,
    upload_url: signed.url,
    expires_at: signed.expires_at,
  };
}

/** After the client uploaded to the signed URL, flip pending → ready (MSG-05). */
export async function completeAttachmentUpload(opts: {
  db: SqlClient;
  ticketId: string;
  attachmentId: string;
  actorType: 'agent' | 'integration' | 'customer';
  actorId: string;
  store?: ObjectStore;
}): Promise<AttachmentRow | null> {
  const existing = await getAttachmentForTicket(opts.db, opts.ticketId, opts.attachmentId);
  if (!existing) return null;
  if (existing.status === 'ready') {
    const [withUrl] = await withSignedDownloadUrls(opts.store, [existing]);
    return withUrl ?? existing;
  }

  const updated = await withTransaction(opts.db, async (tx) =>
    markAttachmentReadyWithEventAndOutbox(tx, {
      ticket_id: opts.ticketId,
      attachment_id: opts.attachmentId,
      actor_type: opts.actorType,
      actor_id: opts.actorId,
    }),
  );
  if (!updated) {
    // Race: another request completed it; re-read.
    const again = await getAttachmentForTicket(opts.db, opts.ticketId, opts.attachmentId);
    if (!again) return null;
    const [withUrl] = await withSignedDownloadUrls(opts.store, [again]);
    return withUrl ?? again;
  }

  const row: AttachmentRow = {
    id: updated.id,
    ticket_id: updated.ticket_id,
    message_id: updated.message_id,
    storage_key: updated.storage_key,
    filename: updated.filename,
    mime_type: updated.mime_type,
    size_bytes: updated.size_bytes,
    status: updated.status,
    download_url: null,
    created_at: updated.created_at,
  };
  const [withUrl] = await withSignedDownloadUrls(opts.store, [row]);
  return withUrl ?? row;
}

export { AttachmentValidationError };
