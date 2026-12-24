import { getOwnerWindow } from '../../utils/owner-window.js';

type FormReset = () => void;

/**
 * Lets the controls of `form` wrap its `reset` and leave in any order without keeping one another
 * in memory. React Aria's controls each replace `form.reset` with a function that calls the one
 * they found, and put that one back when they leave. As a plain property that only unwinds from
 * the last to the first, while React removes controls from the first to the last, so a closed
 * section stayed reachable from the form. Here every read of `reset` returns a function of its own,
 * a write files its function above the one read last, and giving back a function that was read
 * removes what was filed above it. A call runs the filed functions from the last to the first, each
 * inside the one before, down to the browser's own reset.
 *
 * Give it to a form's ref: refs attach before any control's effect reads `reset`.
 */
export function ownFormReset(form: HTMLFormElement | null): void {
  // A form already set up, or one with a control named `reset`, which hides the method and which
  // `Form` warns about.
  if (!form || Object.hasOwn(form, 'reset') || form.elements.namedItem('reset')) return;
  const native = getOwnerWindow(form).HTMLFormElement.prototype;
  /** The functions filed, each under the read it wraps, the innermost first. */
  const filed = new Map<FormReset, FormReset>();
  const reads = new WeakSet<FormReset>();
  let lastRead: FormReset | undefined;
  const runBelow = (read: FormReset) => {
    const order = [...filed.keys()];
    const level = filed.has(read) ? order.indexOf(read) : order.length;
    const below = level > 0 ? order[level - 1] : undefined;
    const wrapper = below && filed.get(below);
    if (wrapper) wrapper.call(form);
    else native.reset.call(form);
  };
  Object.defineProperty(form, 'reset', {
    configurable: true,
    enumerable: false,
    get: () => {
      const read: FormReset = () => runBelow(read);
      reads.add(read);
      lastRead = read;
      return read;
    },
    set: (next: FormReset) => {
      // A read given back takes out what was filed above it, if anything was.
      if (filed.delete(next) || reads.has(next)) return;
      filed.set(lastRead && !filed.has(lastRead) ? lastRead : () => native.reset.call(form), next);
      lastRead = undefined;
    },
  });
}
