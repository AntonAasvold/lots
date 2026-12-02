/** Typed id prefixes used across Lots (see docs/SPEC.md). */
export const ID_PREFIXES = [
  'agt',
  'grp',
  'cus',
  'tkt',
  'msg',
  'att',
  'cli',
  'whk',
  'evt',
  'ntf',
  'whd',
] as const;

export type IdPrefix = (typeof ID_PREFIXES)[number];

const PREFIX_SET = new Set<string>(ID_PREFIXES);

/** Creates a text id `prefix_` + 32 hex chars (UUID without dashes). */
export function createId(prefix: IdPrefix): string {
  return `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`;
}

/** Returns true if value looks like a Lots id with a known prefix. */
export function isId(value: string, prefix?: IdPrefix): boolean {
  const match = /^(?<prefix>[a-z]{3})_(?<body>[0-9a-f]{32})$/.exec(value);
  if (!match?.groups) return false;
  const p = match.groups.prefix;
  if (!p || !PREFIX_SET.has(p)) return false;
  if (prefix && p !== prefix) return false;
  return true;
}
