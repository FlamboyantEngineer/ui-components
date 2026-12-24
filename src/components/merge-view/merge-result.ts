// A three-way merge's result for the resolutions a merge view reports.

import { mergeThreeWay } from '../../utils/three-way-merge.js';
import {
  type ConflictMarkers,
  countConflicts,
  createMergeBlocks,
  createMergeText,
  type MergeConflictResolution,
} from './merge-blocks.js';

/** A merge for given resolutions: the result text and how each conflict stands. */
export interface MergeViewResult {
  /**
   * The merged text: clean changes applied, each resolved conflict's result, and each unresolved
   * conflict's sides between conflict markers.
   */
  text: string;
  /** Each conflict's resolution, in order: the objects given, unresolved where none was. */
  resolutions: readonly MergeConflictResolution[];
  /** How many conflicts are unresolved. */
  unresolved: number;
}

const unresolved: MergeConflictResolution = Object.freeze({ resolution: 'unresolved' });

/**
 * `resolutions` fitted to `count` conflicts: a missing one is unresolved and an extra one is left
 * out. The same list when it fits, so the conflicts it holds keep their objects.
 */
export function fitResolutions(
  resolutions: readonly MergeConflictResolution[] | undefined,
  count: number,
): readonly MergeConflictResolution[] {
  if (resolutions?.length === count) return resolutions;
  return Array.from({ length: count }, (_, index) => resolutions?.[index] ?? unresolved);
}

export function countUnresolved(states: readonly MergeConflictResolution[]): number {
  return states.filter((entry) => entry.resolution === 'unresolved').length;
}

/**
 * The merge of three texts with each conflict resolved as `resolutions` says, as `MergeView`
 * reports them through `onResolutionsChange`; without them every conflict is unresolved, so a host
 * learns a merge that needs no action (`unresolved` is 0) without drawing the view. `markers` name
 * the sides on unresolved conflicts' markers, as the view's side labels do.
 */
export function getMergeViewResult(options: {
  base: string;
  ours: string;
  theirs: string;
  markers: ConflictMarkers;
  resolutions?: readonly MergeConflictResolution[] | undefined;
}): MergeViewResult {
  const { base, ours, theirs, markers } = options;
  const blocks = createMergeBlocks(mergeThreeWay(base, ours, theirs));
  const states = fitResolutions(options.resolutions, countConflicts(blocks));
  return {
    text: createMergeText({ blocks, states, markers, texts: { base, ours, theirs } }),
    resolutions: states,
    unresolved: countUnresolved(states),
  };
}
