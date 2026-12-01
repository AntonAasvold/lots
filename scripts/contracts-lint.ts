/**
 * F2-01 / F6-01: lint OpenAPI + AsyncAPI contracts. Validates structure and Lots conventions.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import { parse as parseYaml } from 'yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const contractsDir = join(root, 'contracts');

type Json = Record<string, unknown>;

const REQUIRED_EVENT_TYPES = [
  'ticket.created.v1',
  'ticket.updated.v1',
  'ticket.status_changed.v1',
  'ticket.assigned.v1',
  'message.created.v1',
  'ticket.closed.v1',
] as const;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listContractFiles(): string[] {
  return readdirSync(contractsDir)
    .filter((f) => f.endsWith('.yaml') && f !== 'common.yaml')
    .map((f) => join(contractsDir, f));
}

function collectOperations(doc: Json): Array<{ method: string; path: string; op: Json }> {
  const paths = isObject(doc.paths) ? doc.paths : {};
  const out: Array<{ method: string; path: string; op: Json }> = [];
  for (const [path, item] of Object.entries(paths)) {
    if (!isObject(item)) continue;
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const op = item[method];
      if (isObject(op)) out.push({ method, path, op });
    }
  }
  return out;
}

function hasIdempotencyKey(op: Json): boolean {
  const params = op.parameters;
  if (!Array.isArray(params)) return false;
  return params.some((p) => {
    if (!isObject(p)) return false;
    if (p.$ref === './common.yaml#/components/parameters/IdempotencyKey') return true;
    return p.name === 'Idempotency-Key' && p.in === 'header';
  });
}

function pageSchemaOk(schema: Json | undefined, where: string, problems: string[]): void {
  if (!schema) {
    problems.push(`${where}: missing page schema`);
    return;
  }
  // Unwrap $ref locally is hard; check inline required/data shape when present.
  if (schema.$ref) return;
  const required = Array.isArray(schema.required) ? schema.required : [];
  if (!required.includes('data')) {
    problems.push(`${where}: page schema must require "data" (not items)`);
  }
  const props = isObject(schema.properties) ? schema.properties : {};
  if (!('data' in props)) {
    problems.push(`${where}: page schema must have property "data"`);
  }
  if ('items' in props || 'nextCursor' in props) {
    problems.push(`${where}: use { data, next_cursor }, not Petvold { items, nextCursor }`);
  }
}

async function lintOpenApi(file: string, doc: Json): Promise<string[]> {
  const problems: string[] = [];

  if (doc.openapi !== '3.1.0') {
    problems.push(`${file}: openapi must be "3.1.0"`);
  }

  try {
    await SwaggerParser.validate(file);
  } catch (err) {
    problems.push(`${file}: OpenAPI validation failed: ${(err as Error).message}`);
  }

  for (const { method, path, op } of collectOperations(doc)) {
    const id = `${method.toUpperCase()} ${path}`;
    if (typeof op.operationId !== 'string' || !op.operationId) {
      problems.push(`${id}: missing operationId`);
    }
    if (method === 'post' && !hasIdempotencyKey(op)) {
      problems.push(`${id}: POST must require Idempotency-Key`);
    }

    const responses = isObject(op.responses) ? op.responses : {};
    for (const [code, res] of Object.entries(responses)) {
      if (!isObject(res)) continue;
      if (!['200', '201'].includes(code)) continue;
      const content = isObject(res.content) ? res.content : {};
      const json = isObject(content['application/json']) ? content['application/json'] : undefined;
      const schema = json && isObject(json.schema) ? json.schema : undefined;
      if (
        schema &&
        isObject(schema.properties) &&
        ('data' in schema.properties || 'items' in schema.properties)
      ) {
        pageSchemaOk(schema, `${id} ${code}`, problems);
      }
    }
  }

  return problems;
}

/** F6-01: structural AsyncAPI checks without pulling a full AsyncAPI parser. */
function lintAsyncApi(file: string, doc: Json): string[] {
  const problems: string[] = [];
  if (doc.asyncapi !== '3.0.0') {
    problems.push(`${file}: asyncapi must be "3.0.0"`);
  }

  const messages = isObject(doc.components) && isObject(doc.components.messages)
    ? doc.components.messages
    : {};
  const names = new Set(
    Object.values(messages)
      .filter(isObject)
      .map((m) => m.name)
      .filter((n): n is string => typeof n === 'string'),
  );
  for (const type of REQUIRED_EVENT_TYPES) {
    if (!names.has(type)) {
      problems.push(`${file}: missing message name ${type}`);
    }
  }

  const channels = isObject(doc.channels) ? doc.channels : {};
  if (!('webhookDeliveries' in channels)) {
    problems.push(`${file}: missing channel webhookDeliveries`);
  }

  const operations = isObject(doc.operations) ? doc.operations : {};
  const send = isObject(operations.sendWebhook) ? operations.sendWebhook : null;
  if (!send || send.action !== 'send') {
    problems.push(`${file}: operations.sendWebhook.action must be "send"`);
  }

  const envelope =
    isObject(doc.components) &&
    isObject(doc.components.schemas) &&
    isObject(doc.components.schemas.CloudEventEnvelope)
      ? doc.components.schemas.CloudEventEnvelope
      : null;
  if (!envelope) {
    problems.push(`${file}: missing CloudEventEnvelope schema`);
  } else {
    const required = Array.isArray(envelope.required) ? envelope.required : [];
    for (const field of ['specversion', 'id', 'type', 'source', 'subject', 'time', 'data']) {
      if (!required.includes(field)) {
        problems.push(`${file}: CloudEventEnvelope must require ${field}`);
      }
    }
  }

  return problems;
}

async function lintFile(file: string): Promise<string[]> {
  const raw = readFileSync(file, 'utf8');
  const doc = parseYaml(raw) as Json;
  if (typeof doc.asyncapi === 'string') {
    return lintAsyncApi(file, doc);
  }
  return lintOpenApi(file, doc);
}

const files = listContractFiles();
if (files.length === 0) {
  console.error('contracts:lint: no surface contracts found in contracts/');
  process.exit(1);
}

const all: string[] = [];
for (const file of files) {
  all.push(...(await lintFile(file)));
}

if (all.length) {
  console.error('contracts:lint failed:');
  for (const p of all) console.error(`  - ${p}`);
  process.exit(1);
}

const openapiCount = files.filter((f) => basename(f) !== 'events.yaml').length;
const asyncapiCount = files.length - openapiCount;
console.log(
  `contracts:lint ok (${openapiCount} OpenAPI, ${asyncapiCount} AsyncAPI)`,
);
