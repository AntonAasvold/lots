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
  endpointAcceptsEvent,
  enqueueWebhookDeliveries,
  listActiveWebhookEndpoints,
  toCloudEvent,
  versionEventType,
  type CloudEvent,
  type WebhookDelivery,
  type WebhookEndpoint,
} from './webhooks.ts';
