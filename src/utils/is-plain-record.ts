const objectConstructorSource = Function.prototype.toString.call(Object);

/** Whether a record has no prototype or the ordinary Object prototype of its realm. */
// oxlint-disable-next-line quality/no-object-parameters, quality/no-unsafe-dictionary-type -- a type guard: it decides whether any object is a plain record, whose values callers check before use
export function isPlainRecord(value: object): value is Record<string, unknown> {
  if (Object.prototype.toString.call(value) !== '[object Object]') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype === null || prototype === Object.prototype) return true;
  if (typeof prototype !== 'object' || Object.getPrototypeOf(prototype) !== null) return false;
  // A class extending null also has a root prototype. Only the realm's Object constructor owns
  // its ordinary object prototype. Read the descriptor without calling a user-defined getter.
  const constructor: unknown = Object.getOwnPropertyDescriptor(prototype, 'constructor')?.value;
  return (
    typeof constructor === 'function' &&
    Function.prototype.toString.call(constructor) === objectConstructorSource &&
    constructor.prototype === prototype
  );
}
