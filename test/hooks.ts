// Asserts that rendered markup matches the hook tables in specs/ (specs/README.md#hooks).

import { inject } from 'vitest';
import type { SpecHook, SpecHooks } from './hook-table.js';

export interface HookExpectations {
  /** Slots that must be rendered, by slot name (`icon`) or full class; `'all'` requires every declared slot. */
  slots?: readonly string[] | 'all';
  /** `data-*` attributes the test passed as caller attributes; they are exempt from the spec check. */
  callerAttributes?: readonly string[];
  /**
   * The `data-slot` names the presentation under test gives, by hook class (UIC-HOOKS-1.6): an
   * element with one of these classes must carry exactly that name, or none for `null`, in place
   * of a declared one.
   */
  dataSlots?: Readonly<Record<string, string | null>>;
}

/** What the element checks share: class owners, exempt attributes, and the findings so far. */
interface CheckContext {
  /** The spec declaring a class: the one under test, else the one that registers it. */
  ownerOf: (token: string) => SpecHooks | undefined;
  callerAttributes: Set<string>;
  dataSlots: Readonly<Record<string, string | null>>;
  problems: string[];
  seen: Set<string>;
}

/** Third-party markers that are not part of any component's contract. */
const ignoredData = /^data-(rac|react-aria-[a-z-]+|testid|lab-[a-z-]+)$/;

/** The shadcn/ui slot name attribute, declared in the Values column of root and slot rows. */
const dataSlotAttribute = 'data-slot';

function isClassHook(entry: SpecHook): boolean {
  return entry.kind === 'root' || entry.kind === 'slot';
}

/**
 * The `data-slot` names an element may carry: those its slot classes declare, else those its root
 * classes declare, so a composed part (`ui-dialog__close`, also `ui-button`) carries the part's name.
 * A class the test names in `dataSlots` takes that name instead of its declared ones.
 */
function expectedDataSlots(hookClasses: string[], context: CheckContext): Set<string> {
  const { ownerOf, dataSlots } = context;
  const declared = (classes: string[]) =>
    classes.flatMap((token) => {
      if (Object.hasOwn(dataSlots, token)) return dataSlots[token] ?? [];
      return (ownerOf(token)?.hooks ?? [])
        .filter((entry) => entry.hook === token && isClassHook(entry))
        .flatMap((entry) => entry.values ?? []);
    });
  const fromSlots = declared(hookClasses.filter((token) => token.includes('__')));
  return new Set(fromSlots.length > 0 ? fromSlots : declared(hookClasses));
}

function checkDataSlot(
  element: Element,
  hookClasses: string[],
  context: CheckContext,
  label: string,
) {
  if (context.callerAttributes.has(dataSlotAttribute)) return;
  const expected = expectedDataSlots(hookClasses, context);
  const actual = element.getAttribute(dataSlotAttribute);
  if (actual === null) {
    if (expected.size > 0)
      context.problems.push(`${label} lacks data-slot ${[...expected].join(' or ')}`);
  } else if (!expected.has(actual)) {
    const allowed =
      expected.size > 0 ? `, expected ${[...expected].join(' or ')}` : ', which no spec declares';
    context.problems.push(`${label} has data-slot="${actual}"${allowed}`);
  }
}

/** The data attributes and properties the specs owning an element allow, with their values. */
function collectAllowedHooks(specs: Iterable<SpecHooks>): Map<string, string[] | null> {
  const allowed = new Map<string, string[] | null>();
  for (const entry of [...specs].flatMap((spec) => spec.hooks)) {
    if (isClassHook(entry)) continue;
    const previous = allowed.get(entry.hook);
    const merged =
      previous === null || entry.values === null ? null : [...(previous ?? []), ...entry.values];
    allowed.set(entry.hook, merged);
  }
  return allowed;
}

/** The specs owning an element's hook classes; undeclared classes are reported. */
function findOwners(hookClasses: string[], context: CheckContext): Set<SpecHooks> {
  const specs = new Set<SpecHooks>();
  for (const token of hookClasses) {
    context.seen.add(token);
    const owner = context.ownerOf(token);
    if (owner) specs.add(owner);
    else context.problems.push(`class ${token} is not declared in any spec`);
  }
  return specs;
}

function checkAttribute(attribute: Attr, allowed: Map<string, string[] | null>, label: string) {
  if (!allowed.has(attribute.name)) {
    return `${label} carries undeclared ${attribute.name}="${attribute.value}"`;
  }
  const values = allowed.get(attribute.name);
  if (values && !values.includes(attribute.value)) {
    return `${label} has ${attribute.name}="${attribute.value}", expected one of ${values.join(', ')}`;
  }
  return null;
}

/** An HTML or SVG element's inline style; none for other elements. */
function inlineStyle(element: Element): CSSStyleDeclaration | undefined {
  const view = element.ownerDocument.defaultView;
  if (!view) return undefined;
  return element instanceof view.HTMLElement || element instanceof view.SVGElement
    ? element.style
    : undefined;
}

function checkElement(element: Element, context: CheckContext): void {
  const hookClasses = [...element.classList].filter((token) => token.startsWith('ui-'));
  if (hookClasses.length === 0) return;
  const allowed = collectAllowedHooks(findOwners(hookClasses, context));
  const label = hookClasses.join(' ');
  checkDataSlot(element, hookClasses, context, label);
  for (const attribute of element.attributes) {
    if (!attribute.name.startsWith('data-') || ignoredData.test(attribute.name)) continue;
    if (attribute.name === dataSlotAttribute) continue;
    if (context.callerAttributes.has(attribute.name)) continue;
    const problem = checkAttribute(attribute, allowed, label);
    if (problem) context.problems.push(problem);
  }
  const style = inlineStyle(element);
  for (let index = 0; style && index < style.length; index += 1) {
    const property = style.item(index);
    if (property.startsWith('--ui-') && !allowed.has(property)) {
      context.problems.push(`${label} sets undeclared custom property ${property}`);
    }
  }
}

/** The slot classes a test requires, resolved from slot names to declared classes. */
function resolveRequiredSlots(target: SpecHooks, slots: HookExpectations['slots']): string[] {
  const declared = target.hooks.filter((entry) => entry.kind === 'slot').map((entry) => entry.hook);
  if (slots === 'all') return declared;
  return (slots ?? []).map((slot) =>
    slot.startsWith('ui-')
      ? slot
      : (declared.find((hook) => hook.endsWith(`__${slot}`)) ?? `<undeclared slot ${slot}>`),
  );
}

/** Every spec's hook table, keyed by spec name (file name without `.md`). */
export const specRegistry: ReadonlyMap<string, SpecHooks> = new Map(
  inject('specHooks').map((spec) => [spec.name, spec]),
);

/** The spec declaring each root and slot class of `specs`; a later spec wins over an earlier one. */
function classOwners(specs: Iterable<SpecHooks>): Map<string, SpecHooks> {
  return new Map(
    [...specs].flatMap((spec) => spec.hooks.filter(isClassHook).map(({ hook }) => [hook, spec])),
  );
}

const registeredOwners = classOwners(specRegistry.values());

/**
 * Fails unless the markup under `container` matches the spec:
 * - every `ui-*` class is declared by some spec;
 * - every `data-*` attribute and `--ui-*` property on a hooked element is declared by a spec that owns
 *   one of that element's classes, with an allowed value;
 * - a hooked element carries the `data-slot` name its classes declare, and none when they declare none;
 * - the spec's root renders, and so do the required slots.
 */
export function expectHooksMatchSpec(
  container: Element,
  spec: string | SpecHooks,
  expectations: HookExpectations = {},
): void {
  const target = typeof spec === 'string' ? specRegistry.get(spec) : spec;
  if (!target) throw new Error(`No spec named ${String(spec)} in specs/`);

  const targetOwners = classOwners([target]);
  const callerAttributes = new Set(expectations.callerAttributes ?? []);
  const dataSlots = expectations.dataSlots ?? {};
  const context: CheckContext = {
    ownerOf: (token) => targetOwners.get(token) ?? registeredOwners.get(token),
    callerAttributes,
    dataSlots,
    problems: [],
    seen: new Set<string>(),
  };
  for (const element of [container, ...container.querySelectorAll('*')]) {
    checkElement(element, context);
  }

  const { problems, seen } = context;
  const roots = target.hooks.filter((entry) => entry.kind === 'root').map((entry) => entry.hook);
  if (!roots.some((root) => seen.has(root))) {
    problems.push(`none of the roots ${roots.join(', ')} rendered`);
  }
  for (const slot of resolveRequiredSlots(target, expectations.slots)) {
    if (!seen.has(slot)) problems.push(`slot ${slot} did not render`);
  }
  if (problems.length > 0) {
    throw new Error(`Hooks do not match spec ${target.name}:\n  ${problems.join('\n  ')}`);
  }
}
