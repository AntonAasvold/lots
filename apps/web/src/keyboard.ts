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

const WA_EDITABLE = new Set([
  'WA-INPUT',
  'WA-TEXTAREA',
  'WA-SELECT',
  'WA-COMBOBOX',
  'WA-CHECKBOX',
  'WA-RADIO',
  'WA-SWITCH',
  'WA-SLIDER',
  'WA-RATING',
]);

type MaybeElement = {
  tagName?: string;
  isContentEditable?: boolean;
  shadowRoot?: { activeElement: Element | null } | null;
};

function isEditableNode(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false;
  const el = node as MaybeElement;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  // Web Awesome form controls retarget key events to the host (shadow DOM).
  if (WA_EDITABLE.has(tag)) return true;
  return false;
}

/**
 * True when the user is typing in a field. Handles native controls, contenteditable,
 * and Web Awesome hosts (`wa-input` etc.) via composedPath / activeElement.
 */
export function isTypingTarget(
  target: EventTarget | null,
  event?: Event | null,
): boolean {
  if (event && typeof event.composedPath === 'function') {
    for (const node of event.composedPath()) {
      if (isEditableNode(node)) return true;
    }
  }
  if (isEditableNode(target)) return true;

  if (typeof document !== 'undefined') {
    const active = document.activeElement as MaybeElement | null;
    if (isEditableNode(active)) return true;
    const inner = active?.shadowRoot?.activeElement ?? null;
    if (isEditableNode(inner)) return true;
  }
  return false;
}
