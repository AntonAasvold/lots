import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DEFAULT_ATTACHMENT_URL_TTL_SEC } from './limits.ts';
import type { DownloadUrlInput, ObjectStore, SignedUrl, UploadUrlInput } from './types.ts';

export type S3StoreConfig = {
  bucket: string;
  endpoint?: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
};

export class S3ObjectStore implements ObjectStore {
  private readonly s3: S3Client;

  constructor(private readonly config: S3StoreConfig) {
    this.s3 = new S3Client({
      region: config.region ?? 'us-east-1',
      ...(config.endpoint ? { endpoint: config.endpoint, forcePathStyle: true } : {}),
      ...(config.accessKeyId && config.secretAccessKey
        ? {
            credentials: {
              accessKeyId: config.accessKeyId,
              secretAccessKey: config.secretAccessKey,
            },
          }
        : {}),
    });
  }

  async createUploadUrl(input: UploadUrlInput): Promise<SignedUrl> {
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    const command = new PutObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ...(input.contentLength !== undefined ? { ContentLength: input.contentLength } : {}),
    });
    const url = await getSignedUrl(this.s3, command, { expiresIn: ttl });
    return { url, expires_at: expiresAt };
  }

  async createDownloadUrl(input: DownloadUrlInput): Promise<SignedUrl> {
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();
    const command = new GetObjectCommand({
      Bucket: this.config.bucket,
      Key: input.key,
      ...(input.filename
        ? {
            ResponseContentDisposition: `attachment; filename="${input.filename.replaceAll('"', '')}"`,
          }
        : {}),
    });
    const url = await getSignedUrl(this.s3, command, { expiresIn: ttl });
    return { url, expires_at: expiresAt };
  }

  destroy(): void {
    this.s3.destroy();
  }
}

export function s3ConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): S3StoreConfig | null {
  if (!env.S3_BUCKET) return null;
  return {
    bucket: env.S3_BUCKET,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
    ...(env.S3_REGION ? { region: env.S3_REGION } : {}),
    ...(env.S3_ACCESS_KEY ? { accessKeyId: env.S3_ACCESS_KEY } : {}),
    ...(env.S3_SECRET_KEY ? { secretAccessKey: env.S3_SECRET_KEY } : {}),
  };
}
