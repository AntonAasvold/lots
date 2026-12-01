/** Private object storage used for ticket attachments (NFR-05). */

export type SignedUrl = {
  url: string;
  expires_at: string;
};

export type UploadUrlInput = {
  key: string;
  contentType: string;
  /** Declared upload size; S3/Azure may still enforce separately. */
  contentLength?: number;
  /** Seconds until the URL expires (default 600 = 10 min). */
  ttlSeconds?: number;
};

export type DownloadUrlInput = {
  key: string;
  ttlSeconds?: number;
  /** Suggested filename for Content-Disposition. */
  filename?: string;
};

export interface ObjectStore {
  createUploadUrl(input: UploadUrlInput): Promise<SignedUrl>;
  createDownloadUrl(input: DownloadUrlInput): Promise<SignedUrl>;
  destroy?(): void;
}
