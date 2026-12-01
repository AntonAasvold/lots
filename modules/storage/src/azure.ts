import {
  BlobSASPermissions,
  BlobServiceClient,
  SASProtocol,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import { DEFAULT_ATTACHMENT_URL_TTL_SEC } from './limits.ts';
import type { DownloadUrlInput, ObjectStore, SignedUrl, UploadUrlInput } from './types.ts';

export type AzureStoreConfig = {
  /** Full connection string, or account URL + key. */
  connectionString?: string;
  accountName?: string;
  accountKey?: string;
  accountUrl?: string;
  container: string;
};

function sharedKey(config: AzureStoreConfig): StorageSharedKeyCredential | null {
  if (config.accountName && config.accountKey) {
    return new StorageSharedKeyCredential(config.accountName, config.accountKey);
  }
  if (config.connectionString) {
    const name = /AccountName=([^;]+)/i.exec(config.connectionString)?.[1];
    const key = /AccountKey=([^;]+)/i.exec(config.connectionString)?.[1];
    if (name && key) return new StorageSharedKeyCredential(name, key);
  }
  return null;
}

function serviceClient(config: AzureStoreConfig): BlobServiceClient {
  if (config.connectionString) {
    return BlobServiceClient.fromConnectionString(config.connectionString);
  }
  const cred = sharedKey(config);
  if (!config.accountUrl || !cred) {
    throw new Error('Azure storage requires connectionString or accountUrl + account key');
  }
  return new BlobServiceClient(config.accountUrl, cred);
}

export class AzureBlobObjectStore implements ObjectStore {
  private readonly client: BlobServiceClient;
  private readonly credential: StorageSharedKeyCredential;

  constructor(private readonly config: AzureStoreConfig) {
    const cred = sharedKey(config);
    if (!cred) {
      throw new Error('Azure Blob SAS signing requires account name and key');
    }
    this.credential = cred;
    this.client = serviceClient(config);
  }

  private async signedUrl(
    key: string,
    permissions: string,
    ttlSeconds: number,
  ): Promise<SignedUrl> {
    const expiresOn = new Date(Date.now() + ttlSeconds * 1000);
    const sas = generateBlobSASQueryParameters(
      {
        containerName: this.config.container,
        blobName: key,
        permissions: BlobSASPermissions.parse(permissions),
        expiresOn,
        protocol: SASProtocol.HttpsAndHttp,
      },
      this.credential,
    ).toString();
    const blob = this.client.getContainerClient(this.config.container).getBlobClient(key);
    return { url: `${blob.url}?${sas}`, expires_at: expiresOn.toISOString() };
  }

  createUploadUrl(input: UploadUrlInput): Promise<SignedUrl> {
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    return this.signedUrl(input.key, 'cw', ttl);
  }

  createDownloadUrl(input: DownloadUrlInput): Promise<SignedUrl> {
    const ttl = input.ttlSeconds ?? DEFAULT_ATTACHMENT_URL_TTL_SEC;
    return this.signedUrl(input.key, 'r', ttl);
  }
}

export function azureConfigFromEnv(
  env: Record<string, string | undefined> = process.env,
): AzureStoreConfig | null {
  const container = env.AZURE_STORAGE_CONTAINER ?? env.AZURE_BLOB_CONTAINER;
  if (!container) return null;
  if (env.AZURE_STORAGE_CONNECTION_STRING) {
    return { connectionString: env.AZURE_STORAGE_CONNECTION_STRING, container };
  }
  if (env.AZURE_STORAGE_ACCOUNT && env.AZURE_STORAGE_KEY) {
    return {
      accountName: env.AZURE_STORAGE_ACCOUNT,
      accountKey: env.AZURE_STORAGE_KEY,
      accountUrl:
        env.AZURE_STORAGE_ACCOUNT_URL ??
        `https://${env.AZURE_STORAGE_ACCOUNT}.blob.core.windows.net`,
      container,
    };
  }
  return null;
}
