'use client';

import { useState } from 'react';

function hasChangedValues<V extends object>(draft: V, values: V): boolean {
  const left: [string, unknown][] = Object.entries(draft);
  const right = new Map<string, unknown>(Object.entries(values));
  if (left.length !== right.size) return true;
  return left.some(([key, value]) => !right.has(key) || !Object.is(value, right.get(key)));
}

/**
 * A draft of settings values: what the controls show while a save-mode dialog is open. It holds
 * nothing until the first change, so it starts from the host's values each time it is reset.
 */
export function useSettingsDraft<V extends object>(values: V) {
  const [draft, setDraft] = useState<V | null>(null);
  return {
    shown: draft ?? values,
    isDirty: draft !== null && hasChangedValues(draft, values),
    change: (next: V) => setDraft(next),
    reset: () => setDraft(null),
  };
}
