import assert from 'node:assert/strict';
import { test } from 'node:test';
import { azureConfigFromEnv } from '../src/azure.ts';
import { objectStoreFromEnv } from '../src/from-env.ts';
import { s3ConfigFromEnv } from '../src/s3.ts';

test('NFR-05: s3ConfigFromEnv requires bucket', () => {
  assert.equal(s3ConfigFromEnv({}), null);
  const cfg = s3ConfigFromEnv({
    S3_BUCKET: 'lots',
    S3_ENDPOINT: 'http://127.0.0.1:9002',
    S3_ACCESS_KEY: 'lots',
    S3_SECRET_KEY: 'secret',
  });
  assert.ok(cfg);
  assert.equal(cfg.bucket, 'lots');
});

test('NFR-05: azureConfigFromEnv accepts connection string', () => {
  const cfg = azureConfigFromEnv({
    AZURE_STORAGE_CONNECTION_STRING:
      'DefaultEndpointsProtocol=https;AccountName=lotsacct;AccountKey=abc123==;EndpointSuffix=core.windows.net',
    AZURE_STORAGE_CONTAINER: 'lots',
  });
  assert.ok(cfg);
  assert.equal(cfg.container, 'lots');
});

test('NFR-05: objectStoreFromEnv picks s3 by default when bucket set', () => {
  const store = objectStoreFromEnv({
    S3_BUCKET: 'lots',
    S3_ACCESS_KEY: 'a',
    S3_SECRET_KEY: 'b',
  });
  assert.ok(store);
  store.destroy?.();
});
