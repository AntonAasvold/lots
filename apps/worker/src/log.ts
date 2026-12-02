export type LogFields = Record<string, unknown>;

export function log(level: 'debug' | 'info' | 'warn' | 'error', msg: string, fields: LogFields = {}): void {
  const line = JSON.stringify({
    level,
    msg,
    time: new Date().toISOString(),
    service: 'worker',
    ...fields,
  });
  if (level === 'error') {
    console.error(line);
    return;
  }
  if (level === 'warn') {
    console.warn(line);
    return;
  }
  console.log(line);
}
