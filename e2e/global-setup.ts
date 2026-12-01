import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Seed demo agents/groups with live Keycloak subjects so OIDC login matches
 * group membership (needed for agent2 to see agent1's ticket via SSE).
 */
export default function globalSetup(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  execFileSync('npm', ['run', 'seed'], { cwd: root, stdio: 'inherit', env: process.env });
}
