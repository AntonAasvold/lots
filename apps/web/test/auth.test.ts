import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sessionFromEnv } from '../src/auth.ts';

test('F3-01: sessionFromEnv requires VITE_OIDC_ISSUER', () => {
  assert.throws(() => sessionFromEnv({}), /VITE_OIDC_ISSUER/);
});

test('F3-01: sessionFromEnv builds an oidc session', () => {
  const session = sessionFromEnv({
    VITE_OIDC_ISSUER: 'http://127.0.0.1:8081/realms/lots',
    VITE_OIDC_CLIENT_ID: 'lots-web',
  });
  assert.equal(session.kind, 'oidc');
});
