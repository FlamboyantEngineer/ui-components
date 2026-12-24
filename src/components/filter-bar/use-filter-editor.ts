'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FilterConditionFields } from './filter-editor.js';

/** The condition editor, downloaded apart from the bar. */
export interface FilterEditorLoad {
  /** The editor's fields, or `null` until they are downloaded. */
  Fields: typeof FilterConditionFields | null;
  /** The last download failed, and `load` tries again. */
  hasFailed: boolean;
  load: () => void;
}

/**
 * Downloads the condition editor, with its date, number and people fields, the first time a reader
 * is about to need it (`load`, on a pointer or focus reaching the bar) or does (`isWanted`), so a
 * bar whose filters nobody edits costs only its chips.
 */
export function useFilterEditor(isWanted: boolean): FilterEditorLoad {
  const [state, setState] = useState<Pick<FilterEditorLoad, 'Fields' | 'hasFailed'>>({
    Fields: null,
    hasFailed: false,
  });
  const load = useCallback(() => {
    import('./filter-editor.js').then(
      (module) =>
        setState((current) =>
          current.Fields ? current : { Fields: module.FilterConditionFields, hasFailed: false },
        ),
      () => setState((current) => (current.Fields ? current : { Fields: null, hasFailed: true })),
    );
  }, []);
  useEffect(() => {
    if (isWanted) load();
  }, [isWanted, load]);
  return { ...state, load };
}
