import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AttachmentValidationError,
  assertAttachmentAllowed,
  attachmentLimitsFromEnv,
  attachmentStorageKey,
  sanitizeFilename,
} from '../src/limits.ts';

test('MSG-05: assertAttachmentAllowed accepts pdf under 25 MB', () => {
  assert.doesNotThrow(() =>
    assertAttachmentAllowed({ mime_type: 'application/pdf', size_bytes: 1024 }),
  );
});

test('MSG-05: assertAttachmentAllowed rejects oversized and unknown MIME', () => {
  assert.throws(
    () => assertAttachmentAllowed({ mime_type: 'application/pdf', size_bytes: 26 * 1024 * 1024 }),
    (err: unknown) => err instanceof AttachmentValidationError,
  );
  assert.throws(
    () => assertAttachmentAllowed({ mime_type: 'application/x-msdownload', size_bytes: 10 }),
    (err: unknown) => err instanceof AttachmentValidationError,
  );
});

test('MSG-05: attachmentLimitsFromEnv parses allow-list', () => {
  const limits = attachmentLimitsFromEnv({
    ATTACHMENT_MAX_BYTES: '1000',
    ATTACHMENT_ALLOWED_MIME: 'image/png, text/plain',
  });
  assert.equal(limits.maxBytes, 1000);
  assert.deepEqual(limits.allowedMimeTypes, ['image/png', 'text/plain']);
});

test('NFR-05: attachmentStorageKey nests ticket and attachment id', () => {
  assert.equal(
    attachmentStorageKey('tkt_1', 'att_1', 'Rapport (final).PDF'),
    'tickets/tkt_1/att_1/Rapport_(final).PDF',
  );
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
});
