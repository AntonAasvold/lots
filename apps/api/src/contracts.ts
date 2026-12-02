/**
 * Serve OpenAPI contracts as JSON/YAML (SPEC: GET /<surface>/openapi.json).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const contractsDir = join(dirname(fileURLToPath(import.meta.url)), '../../../contracts');

export type ContractSurface = 'agent' | 'api' | 'customer';

const files: Record<ContractSurface, string> = {
  agent: 'agent.yaml',
  api: 'api.yaml',
  customer: 'customer.yaml',
};

export function loadContractYaml(surface: ContractSurface): string {
  return readFileSync(join(contractsDir, files[surface]), 'utf8');
}

export function loadContractJson(surface: ContractSurface): string {
  const doc = parseYaml(loadContractYaml(surface));
  return JSON.stringify(doc);
}

export function contractYamlWithBundledCommon(surface: ContractSurface): string {
  // Keep $ref paths relative; Scalar resolves against the served URL directory.
  return loadContractYaml(surface);
}

export function commonYaml(): string {
  return readFileSync(join(contractsDir, 'common.yaml'), 'utf8');
}

export function dumpYaml(doc: unknown): string {
  return stringifyYaml(doc);
}
