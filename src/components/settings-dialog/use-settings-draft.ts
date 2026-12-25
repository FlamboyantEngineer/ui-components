'use client';

import { useState } from 'react';
import type { CallbackResult } from '../../core/props.js';
import { useLatest } from '../../utils/use-latest.js';

function hasChangedValues<V extends object>(draft: V, values: V): boolean {
  const left: [string, unknown][] = Object.entries(draft);
  const right = new Map<string, unknown>(Object.entries(values));
  if (left.length !== right.size) return true;
  return left.some(([key, value]) => !right.has(key) || !Object.is(value, right.get(key)));
}

/** What one opening of the dialog holds: its draft, once something changed, and its question. */
interface SettingsOpening<V extends object> {
  isOpen: boolean;
  draft: V | null;
  /** Whether it asks before throwing the draft away. */
  isAsking: boolean;
}

/** The draft handed to a save, to compare with once the save settled. */
interface SentDraft<V extends object> {
  /** Names the opening that sent it. */
  opening: object;
  values: V;
}

/**
 * The draft of a save-mode dialog: what its controls show while it is open. It holds nothing until
 * the first change and lasts one opening, however the dialog closes, so each opening starts from
 * the host's values.
 */
export function useSettingsDraft<V extends object>(values: V, isOpen: boolean) {
  const start = (): SettingsOpening<V> => ({ isOpen, draft: null, isAsking: false });
  const [state, setState] = useState(start);
  const [opening, setOpening] = useState<object>(() => ({}));
  if (state.isOpen !== isOpen) {
    setState(start());
    setOpening({});
  }
  const shown = state.draft ?? values;
  const latestRef = useLatest<SentDraft<V>>({ opening, values: shown });
  return {
    /** Names this opening: another object each time the dialog opens or closes. */
    opening,
    shown,
    isDirty: state.draft !== null && hasChangedValues(state.draft, values),
    isAsking: state.isAsking,
    change: (draft: V) => setState((current) => ({ ...current, draft })),
    setAsking: (isAsking: boolean) => setState((current) => ({ ...current, isAsking })),
    reset: () => setState(start()),
    /** Saves the draft; resolves to whether this opening still shows what was saved. */
    save: async (onSave: ((values: V) => CallbackResult) | undefined): Promise<boolean> => {
      const sent = latestRef.current;
      await onSave?.(sent.values);
      const now = latestRef.current;
      return now.opening === sent.opening && !hasChangedValues(now.values, sent.values);
    },
  };
}
