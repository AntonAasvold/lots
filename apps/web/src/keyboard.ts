/** Pure keyboard helpers for list navigation (WRK / F3-03). */

export function nextIndex(current: number, length: number): number {
  if (length <= 0) return -1;
  if (current < 0) return 0;
  return Math.min(current + 1, length - 1);
}

export function prevIndex(current: number, length: number): number {
  if (length <= 0) return -1;
  if (current < 0) return 0;
  return Math.max(current - 1, 0);
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}
