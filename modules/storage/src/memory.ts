import { DEFAULT_ATTACHMENT_URL_TTL_SEC } from './limits.ts';
import type { DownloadUrlInput, ObjectStore, SignedUrl, UploadUrlInput } from './types.ts';

/** In-memory store for unit tests (fake signed URLs, no network). */
export class MemoryObjectStore implements ObjectStore {
  readonly uploads = new Map<string, UploadUrlInput>();
  readonly downloads = new Map<string, DownloadUrlInput>();

  async createUploadUrl(input: UploadUrlInput): Promise<SignedUrl> {
    this.uploads.set(input.key, input);
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    return {
      url: `https://storage.test/upload/${encodeURIComponent(input.key)}?ttl=${ttl}`,
      expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async createDownloadUrl(input: DownloadUrlInput): Promise<SignedUrl> {
    this.downloads.set(input.key, input);
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    return {
      url: `https://storage.test/download/${encodeURIComponent(input.key)}?ttl=${ttl}`,
      expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }
}
