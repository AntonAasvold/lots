import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryObjectStore } from '../src/memory.ts';

test('NFR-05: MemoryObjectStore returns upload and download URLs', async () => {
  const store = new MemoryObjectStore();
  const upload = await store.createUploadUrl({
    key: 'tickets/tkt/att/a.pdf',
    contentType: 'application/pdf',
    contentLength: 12,
    ttlSeconds: 120,
  });
  assert.match(upload.url, /upload/);
  assert.ok(Date.parse(upload.expires_at) > Date.now());

  const download = await store.createDownloadUrl({
    key: 'tickets/tkt/att/a.pdf',
    filename: 'a.pdf',
  });
  assert.match(download.url, /download/);
  assert.equal(store.uploads.size, 1);
  assert.equal(store.downloads.size, 1);
});
