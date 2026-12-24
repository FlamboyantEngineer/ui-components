'use client';

import { useCallback, useMemo } from 'react';
import { mergeThreeWay } from '../../utils/three-way-merge.js';
import { useGeneration } from '../../utils/use-generation.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import { countConflicts, createMergeBlocks, type MergeConflictResolution } from './merge-blocks.js';
import { countUnresolved, fitResolutions } from './merge-result.js';

interface MergeStateOptions {
  base: string;
  ours: string;
  theirs: string;
  resolutions: readonly MergeConflictResolution[] | undefined;
  onResolutionsChange: ((resolutions: MergeConflictResolution[]) => void) | undefined;
}

/**
 * A merge view's blocks and conflict resolutions for its texts, controlled by `resolutions` or held
 * here, all unresolved at first: resolving a conflict makes it current and reports the
 * resolutions; held resolutions, the current conflict and the conflict editors' histories start
 * over when a text changes.
 */
export function useMergeState(options: MergeStateOptions) {
  const { base, ours, theirs, resolutions } = options;
  const blocks = useMemo(
    () => createMergeBlocks(mergeThreeWay(base, ours, theirs)),
    [base, ours, theirs],
  );
  const count = useMemo(() => countConflicts(blocks), [blocks]);
  const [own, setOwn] = useStateFor<readonly MergeConflictResolution[] | undefined>(
    blocks,
    undefined,
  );
  const [current, setCurrent] = useStateFor<number | null>(blocks, null);
  const states = useMemo(
    () => fitResolutions(resolutions ?? own, count),
    [resolutions, own, count],
  );
  const generation = useGeneration(blocks);
  // Stable, so the memoized conflict blocks draw again only when their own state changes.
  const latest = useLatest({ ...options, states });
  const resolve = useCallback(
    (conflict: number, next: MergeConflictResolution) => {
      const { states: taken, resolutions: controlled, onResolutionsChange } = latest.current;
      const nextStates = taken.map((entry, index) => (index === conflict ? next : entry));
      if (!controlled) setOwn(nextStates);
      setCurrent(conflict);
      onResolutionsChange?.(nextStates);
    },
    [latest, setOwn, setCurrent],
  );
  return {
    blocks,
    generation,
    states,
    current,
    unresolved: countUnresolved(states),
    resolve,
    setCurrent,
  };
}
