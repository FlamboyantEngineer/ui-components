// Stable identities of a chart's drawn values, apart from their color-slot positions (specs/CHART.md).

import type { Key } from '../../core/props.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';

/**
 * Identities for values along a series, from where each sits: the first value at a place keeps the
 * place's identity and a repeated one counts on, so a value keeps its identity when values are
 * added or removed elsewhere in the series.
 */
export function createPlaceIdentities(): (place: string | number) => string {
  const seen = new Map<string | number, number>();
  return (place) => {
    const repeat = seen.get(place) ?? 0;
    seen.set(place, repeat + 1);
    return toPlaceIdentity(place, repeat);
  };
}

/** The identity of the value a place has seen `repeat` values before. */
export function toPlaceIdentity(place: string | number, repeat: number): string {
  return JSON.stringify([place, repeat]);
}

/** Where a value of the series `seriesId` sits, read back from its identity, or `null`. */
export function readPlaceIdentity(
  key: string,
  seriesId: Key,
): { place: unknown; repeat: unknown } | null {
  const prefix = `${toKeyIdentity(seriesId)}|`;
  if (!key.startsWith(prefix)) return null;
  const read: unknown = JSON.parse(key.slice(prefix.length));
  return Array.isArray(read) ? { place: read[0], repeat: read[1] } : null;
}

/** A drawn value's identity: its series' typed id, then its place along the series. */
export function toValueIdentity(seriesId: Key, place?: string): string {
  const series = toKeyIdentity(seriesId);
  return place === undefined ? series : `${series}|${place}`;
}
