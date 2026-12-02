export const workspace = 'storage' as const;

export type { DownloadUrlInput, ObjectStore, SignedUrl, UploadUrlInput } from './types.ts';

export {
  AttachmentValidationError,
  DEFAULT_ALLOWED_MIME_TYPES,
  DEFAULT_ATTACHMENT_MAX_BYTES,
  DEFAULT_ATTACHMENT_URL_TTL_SEC,
  assertAttachmentAllowed,
  attachmentLimitsFromEnv,
  attachmentStorageKey,
  sanitizeFilename,
  type AttachmentLimits,
} from './limits.ts';

export { S3ObjectStore, s3ConfigFromEnv, type S3StoreConfig } from './s3.ts';
export { AzureBlobObjectStore, azureConfigFromEnv, type AzureStoreConfig } from './azure.ts';
export { MemoryObjectStore } from './memory.ts';
export { objectStoreFromEnv } from './from-env.ts';
