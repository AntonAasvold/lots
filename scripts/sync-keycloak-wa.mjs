/**
 * Copies the Web Awesome subset used by the Keycloak login theme into
 * `dev/keycloak/themes/lots/login/resources/webawesome/`.
 * Run after upgrading `@awesome.me/webawesome`.
 */
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const waRoot = join(root, 'node_modules/@awesome.me/webawesome/dist');
const faSolid = join(root, 'node_modules/@fortawesome/fontawesome-free/svgs/solid');
const outRoot = join(root, 'dev/keycloak/themes/lots/login/resources');
const waOut = join(outRoot, 'webawesome');
const iconsOut = join(outRoot, 'icons/solid');

const entryModules = [
  'components/input/input.js',
  'components/button/button.js',
  'components/checkbox/checkbox.js',
  'components/callout/callout.js',
  'components/icon/icon.js',
  'components/icon/library.js',
];

const styleFiles = [
  'styles/webawesome.css',
  'styles/layers.css',
  'styles/native.css',
  'styles/utilities.css',
  'styles/themes/default.css',
];

const icons = ['eye', 'eye-slash', 'right-to-bracket', 'circle-exclamation'];

function collectDeps(entries) {
  const needed = new Set();
  const importRe =
    /(?:from|import)\s+["'](\.[^"']+)["']/g;
  const queue = [...entries];
  while (queue.length) {
    const rel = queue.pop();
    if (needed.has(rel)) continue;
    needed.add(rel);
    const file = join(waRoot, rel);
    if (!existsSync(file)) {
      throw new Error(`missing Web Awesome file: ${rel}`);
    }
    if (!rel.endsWith('.js')) continue;
    const text = readFileSync(file, 'utf8');
    const base = dirname(file);
    for (const match of text.matchAll(importRe)) {
      const target = resolve(base, match[1]);
      const next = relative(waRoot, target);
      if (!needed.has(next)) queue.push(next);
    }
  }
  return needed;
}

if (!existsSync(waRoot)) {
  console.error('Install dependencies first (missing @awesome.me/webawesome).');
  process.exit(1);
}

rmSync(waOut, { recursive: true, force: true });
rmSync(iconsOut, { recursive: true, force: true });
mkdirSync(waOut, { recursive: true });
mkdirSync(iconsOut, { recursive: true });

const deps = collectDeps(entryModules);
for (const rel of deps) {
  const dest = join(waOut, rel);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(join(waRoot, rel), dest);
}
for (const rel of styleFiles) {
  const dest = join(waOut, rel);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(join(waRoot, rel), dest);
}
for (const name of icons) {
  const src = join(faSolid, `${name}.svg`);
  if (!existsSync(src)) throw new Error(`missing icon ${name}`);
  cpSync(src, join(iconsOut, `${name}.svg`));
}

mkdirSync(join(outRoot, 'js'), { recursive: true });
writeFileSync(
  join(outRoot, 'js/wa-boot.js'),
  `import { registerIconLibrary } from '../webawesome/components/icon/library.js';
registerIconLibrary('default', {
  resolver: (name, _family, variant) => {
    const folder = variant === 'regular' ? 'regular' : 'solid';
    return new URL('../icons/' + folder + '/' + name + '.svg', import.meta.url).href;
  },
  mutator: (svg) => svg.setAttribute('fill', 'currentColor'),
});
await Promise.all([
  import('../webawesome/components/input/input.js'),
  import('../webawesome/components/button/button.js'),
  import('../webawesome/components/checkbox/checkbox.js'),
  import('../webawesome/components/callout/callout.js'),
  import('../webawesome/components/icon/icon.js'),
]);
`,
);

console.log(`Synced ${deps.size} JS modules + ${styleFiles.length} styles + ${icons.length} icons → ${relative(root, waOut)}`);
