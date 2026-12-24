import type { IntlMessageFormat } from 'intl-messageformat';

type MessageElement = ReturnType<IntlMessageFormat['getAst']>[number];

/** The names of the arguments a message takes, in its plural and select branches too. */
export function collectArguments(
  elements: readonly MessageElement[],
  names = new Set<string>(),
): Set<string> {
  for (const element of elements) {
    if ('value' in element && element.type !== 0) names.add(element.value);
    if ('options' in element) {
      for (const option of Object.values(element.options)) collectArguments(option.value, names);
    }
  }
  return names;
}
