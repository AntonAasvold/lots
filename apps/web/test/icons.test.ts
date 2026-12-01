import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const list = JSON.parse(
  readFileSync(new URL('../icons.json', import.meta.url), 'utf8'),
) as { solid: string[]; regular: string[] };

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}

test('F3-WA: every wa-icon name in src is listed in icons.json (no CDN)', () => {
  const src = fileURLToPath(new URL('../src', import.meta.url));
  const used = new Set<string>();
  for (const f of files(src).filter((name) => name.endsWith('.ts'))) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(/<wa-icon[^>]*\sname="([a-z0-9-]+)"/g)) {
      used.add(m[1]!);
    }
  }
  const missing = [...used].filter((n) => !list.solid.includes(n) && !list.regular.includes(n));
  assert.deepEqual(missing, []);
  assert.ok(used.size > 0);
});
