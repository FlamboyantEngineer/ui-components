import { waitFor, within } from '@testing-library/dom';
import { getTreeScope } from './tree-scope.js';

/** The popups with `role` a trigger may have opened: in its shadow root, else in the document. */
function listPopups(trigger: Element, role: string): HTMLElement[] {
  const scope = getTreeScope(trigger);
  const inShadow =
    scope === trigger.ownerDocument
      ? []
      : [...scope.querySelectorAll<HTMLElement>(`[role="${role}"]`)];
  return inShadow.length > 0 ? inShadow : within(trigger.ownerDocument.body).queryAllByRole(role);
}

/**
 * Waits for a popup named in aria-controls to appear in the trigger's document or shadow root.
 * Each referenced ID can name the popup or a container around it. Without a named target the
 * helper takes the last matching popup in the trigger's shadow root, then in the document.
 */
export function findPopup(trigger: Element, role: 'listbox' | 'menu'): Promise<HTMLElement> {
  return waitFor(() => {
    const controls = trigger.getAttribute('aria-controls')?.trim();
    if (controls) {
      const scope = getTreeScope(trigger);
      for (const id of controls.split(/\s+/)) {
        const target = scope.getElementById(id);
        if (target?.getAttribute('role') === role) return target;
        const inner = target?.querySelector<HTMLElement>(`[role="${role}"]`);
        if (inner) return inner;
      }
      throw new Error(`No ${role} in the elements the trigger controls (${controls}).`);
    }
    const popup = listPopups(trigger, role).at(-1);
    if (!popup) throw new Error(`No ${role} is open.`);
    return popup;
  });
}
