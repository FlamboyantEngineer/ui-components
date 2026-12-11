'use client';

import { useText } from './provider.js';
import type { AnyStringModule, UiStrings } from './strings.js';
// oxlint-disable-next-line import/no-namespace -- reads every export of the module, which is the point
import * as modules from './strings/index.js';

const everyModule: readonly AnyStringModule[] = Object.values(modules);

/**
 * Every built-in text in the provider's language, for a host that renders text of the library's
 * own. It bundles the English of every module; components read only theirs through `useText`.
 */
export function useStrings(): UiStrings {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every module listed by the index is compiled, which is all of UiStrings
  return useText<readonly AnyStringModule[]>(...everyModule) as UiStrings;
}
