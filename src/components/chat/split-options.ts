/**
 * Splits `props` into the options `keys` names and the rest. `keys` lists every option of
 * `Options`, so the types refuse a list a new option is missing from; an option not given is
 * `undefined`.
 */
export function splitOptions<Options extends object, Props extends Options>(
  props: Props,
  keys: Readonly<Record<keyof Options, true>>,
): [Options, Omit<Props, keyof Options>] {
  const given = new Map<string, unknown>(Object.entries(props));
  const options = Object.fromEntries(Object.keys(keys).map((key) => [key, given.get(key)]));
  const rest = Object.fromEntries([...given].filter(([key]) => !Object.hasOwn(keys, key)));
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each half holds exactly the props its type names, under their own keys.
  return [options as Options, rest as Omit<Props, keyof Options>];
}
