export const workspace = 'integrations' as const;

export type { SqlClient } from './sql.ts';

export {
  API_KEY_SCOPES,
  clientHasScope,
  findApiClientByKey,
  hashApiKey,
  parseApiKey,
  touchApiClientLastUsed,
  type ApiClient,
  type ApiKeyScope,
  type ParsedApiKey,
} from './api-keys.ts';

export { createRateLimiter, type RateLimitResult } from './rate-limit.ts';

export {
  findIdempotency,
  hashRequestBody,
  purgeExpiredIdempotencyKeys,
  saveIdempotency,
  type IdempotencyRecord,
} from './idempotency.ts';

export {
  InvalidApiClientError,
  createApiClient,
  listApiClients,
  type CreateApiClientInput,
  type CreatedApiClient,
} from './api-clients.ts';

export {
  WEBHOOK_CLAIM_LEASE_MS,
  WEBHOOK_REQUEST_TIMEOUT_MS,
  WEBHOOK_RETRY_DELAYS_MS,
  claimDueWebhookDeliveries,
  deliverDueWebhooksOnce,
  endpointAcceptsEvent,
  enqueueWebhookDeliveries,
  listActiveWebhookEndpoints,
  nextWebhookAttemptAt,
  recordWebhookAttempt,
  sendWebhookDelivery,
  signWebhookBody,
  toCloudEvent,
  verifyWebhookSignature,
  versionEventType,
  type CloudEvent,
  type DueWebhookDelivery,
  type WebhookDelivery,
  type WebhookEndpoint,
  type WebhookTransport,
} from './webhooks.ts';

export {
  WEBHOOK_EVENT_TYPES,
  InvalidWebhookError,
  createWebhookEndpoint,
  getWebhookEndpoint,
  listWebhookDeliveries,
  listWebhookEndpoints,
  updateWebhookEndpoint,
  type AdminWebhookDelivery,
  type AdminWebhookEndpoint,
} from './webhook-admin.ts';
