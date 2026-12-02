import { AzureBlobObjectStore, azureConfigFromEnv } from './azure.ts';
import { S3ObjectStore, s3ConfigFromEnv } from './s3.ts';
import type { ObjectStore } from './types.ts';

/**
 * Pick object store from env (NFR-05).
 * `STORAGE_DRIVER=s3|azure` (default s3 when S3_BUCKET is set).
 */
export function objectStoreFromEnv(
  env: Record<string, string | undefined> = process.env,
): ObjectStore | null {
  const driver = (env.STORAGE_DRIVER ?? '').trim().toLowerCase();
  if (driver === 'azure' || (!driver && env.AZURE_STORAGE_CONNECTION_STRING)) {
    const cfg = azureConfigFromEnv(env);
    return cfg ? new AzureBlobObjectStore(cfg) : null;
  }
  const s3 = s3ConfigFromEnv(env);
  if (s3) return new S3ObjectStore(s3);
  const azure = azureConfigFromEnv(env);
  return azure ? new AzureBlobObjectStore(azure) : null;
}
