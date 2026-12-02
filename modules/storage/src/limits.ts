/** MSG-05 / NFR-05: attachment size and MIME allow-list. */

export const DEFAULT_ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024; // 25 MB
export const DEFAULT_ATTACHMENT_URL_TTL_SEC = 600; // 10 minutes

export const DEFAULT_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;

export class AttachmentValidationError extends Error {
  readonly code = 'attachment_validation';

  constructor(message: string) {
    super(message);
    this.name = 'AttachmentValidationError';
  }
}

export type AttachmentLimits = {
  maxBytes: number;
  allowedMimeTypes: readonly string[];
};

export function attachmentLimitsFromEnv(
  env: Record<string, string | undefined> = process.env,
): AttachmentLimits {
  const maxRaw = env.ATTACHMENT_MAX_BYTES;
  const maxBytes = maxRaw ? Number(maxRaw) : DEFAULT_ATTACHMENT_MAX_BYTES;
  const mimeRaw = env.ATTACHMENT_ALLOWED_MIME?.trim();
  const allowedMimeTypes = mimeRaw
    ? mimeRaw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    : DEFAULT_ALLOWED_MIME_TYPES;
  return {
    maxBytes: Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : DEFAULT_ATTACHMENT_MAX_BYTES,
    allowedMimeTypes,
  };
}

export function assertAttachmentAllowed(
  input: { mime_type: string; size_bytes: number },
  limits: AttachmentLimits = attachmentLimitsFromEnv(),
): void {
  if (!Number.isFinite(input.size_bytes) || input.size_bytes < 1) {
    throw new AttachmentValidationError('size_bytes must be at least 1');
  }
  if (input.size_bytes > limits.maxBytes) {
    throw new AttachmentValidationError(
      `File too large: max ${limits.maxBytes} bytes (got ${input.size_bytes})`,
    );
  }
  const mime = input.mime_type.trim().toLowerCase();
  if (!mime || !limits.allowedMimeTypes.includes(mime)) {
    throw new AttachmentValidationError(`MIME type not allowed: ${input.mime_type}`);
  }
}

/** Safe path segment for object keys (keep extension when present). */
export function sanitizeFilename(filename: string): string {
  const base = filename.trim().replaceAll('\\', '/').split('/').pop() || 'file';
  const cleaned = base.replace(/[^\w.\-()+ ]+/g, '_').replace(/\s+/g, '_');
  return cleaned.slice(0, 180) || 'file';
}

export function attachmentStorageKey(ticketId: string, attachmentId: string, filename: string): string {
  return `tickets/${ticketId}/${attachmentId}/${sanitizeFilename(filename)}`;
}
