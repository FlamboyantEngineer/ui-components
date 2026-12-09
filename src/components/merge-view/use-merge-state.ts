'use client';

import { useCallback, useMemo } from 'react';
import { mergeThreeWay } from '../../utils/three-way-merge.js';
import { useGeneration } from '../../utils/use-generation.js';
import { useLatest } from '../../utils/use-latest.js';
import { useStateFor } from '../../utils/use-state-for.js';
import {
  type ConflictMarkers,
  createMergeBlocks,
  type MergeConflictResolution,
} from './merge-blocks.js';
import { countUnresolved, type MergeViewResult, toMergeViewResult } from './merge-result.js';

interface MergeStateOptions {
  base: string;
  ours: string;
  theirs: string;
  markers: ConflictMarkers;
  resolutions: readonly MergeConflictResolution[] | undefined;
  defaultResolutions: readonly MergeConflictResolution[] | undefined;
  onResolutionsChange: ((resolutions: MergeConflictResolution[]) => void) | undefined;
  onChange: ((result: MergeViewResult) => void) | undefined;
}

const unresolved: MergeConflictResolution = Object.freeze({ resolution: 'unresolved' });

/**
 * `resolutions` fitted to `count` conflicts: a missing one is unresolved and an extra one is left
 * out. The same list when it fits, so the conflicts it holds keep their objects.
 */
function fitResolutions(
  resolutions: readonly MergeConflictResolution[] | undefined,
  count: number,
): readonly MergeConflictResolution[] {
  if (resolutions?.length === count) return resolutions;
  return Array.from({ length: count }, (_, index) => resolutions?.[index] ?? unresolved);
}

/**
 * A merge view's blocks and conflict resolutions for its texts, controlled by `resolutions` or held
 * here from `defaultResolutions`: resolving a conflict makes it current and reports the
 * resolutions and the result; held resolutions, the current conflict and the conflict editors'
 * histories start over when a text changes.
 */
export function useMergeState(options: MergeStateOptions) {
  const { base, ours, theirs, resolutions, defaultResolutions } = options;
  const blocks = useMemo(
    () => createMergeBlocks(mergeThreeWay(base, ours, theirs)),
    [base, ours, theirs],
  );
  const count = useMemo(() => blocks.filter((block) => block.conflict !== null).length, [blocks]);
  const initial = useMemo(
    () => fitResolutions(defaultResolutions, count),
    [defaultResolutions, count],
  );
  const [own, setOwn] = useStateFor(blocks, initial);
  const [current, setCurrent] = useStateFor<number | null>(blocks, null);
  const states = useMemo(
    () => fitResolutions(resolutions ?? own, count),
    [resolutions, own, count],
  );
  const generation = useGeneration(blocks);
  // Stable, so the memoized conflict blocks draw again only when their own state changes.
  const latest = useLatest({ ...options, blocks, states });
  const resolve = useCallback(
    (conflict: number, next: MergeConflictResolution) => {
      const { blocks: merged, states: taken, markers, ...rest } = latest.current;
      const nextStates = taken.map((entry, index) => (index === conflict ? next : entry));
      if (!rest.resolutions) setOwn(nextStates);
      setCurrent(conflict);
      rest.onResolutionsChange?.(nextStates);
      const texts = { base: rest.base, ours: rest.ours, theirs: rest.theirs };
      rest.onChange?.(toMergeViewResult({ blocks: merged, states: nextStates, markers, texts }));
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
