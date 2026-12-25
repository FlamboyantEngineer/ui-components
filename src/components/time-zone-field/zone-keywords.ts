// The texts a time zone is searched by and never shown with (specs/TIME-ZONE-FIELD.md).

import type { TimeZoneEntry } from './time-zones.js';

/** The zones platforms still list by an older identifier, with today's. */
const currentNames: ReadonlyMap<string, string> = new Map([
  ['Africa/Asmera', 'Africa/Asmara'],
  ['America/Buenos_Aires', 'America/Argentina/Buenos_Aires'],
  ['America/Catamarca', 'America/Argentina/Catamarca'],
  ['America/Coral_Harbour', 'America/Atikokan'],
  ['America/Cordoba', 'America/Argentina/Cordoba'],
  ['America/Godthab', 'America/Nuuk'],
  ['America/Indianapolis', 'America/Indiana/Indianapolis'],
  ['America/Jujuy', 'America/Argentina/Jujuy'],
  ['America/Louisville', 'America/Kentucky/Louisville'],
  ['America/Mendoza', 'America/Argentina/Mendoza'],
  ['Asia/Calcutta', 'Asia/Kolkata'],
  ['Asia/Katmandu', 'Asia/Kathmandu'],
  ['Asia/Rangoon', 'Asia/Yangon'],
  ['Asia/Saigon', 'Asia/Ho_Chi_Minh'],
  ['Atlantic/Faeroe', 'Atlantic/Faroe'],
  ['Europe/Kiev', 'Europe/Kyiv'],
  ['Pacific/Enderbury', 'Pacific/Kanton'],
  ['Pacific/Ponape', 'Pacific/Pohnpei'],
  ['Pacific/Truk', 'Pacific/Chuuk'],
]);

/** A zone's identifier as a reader sees it: spaces for underscores. */
export const toZoneLabel = (id: string) => id.replaceAll('_', ' ');

/** An offset as keyboards write it, with and without the leading zero: `UTC+5:45`, `GMT+05:45`. */
function writeOffset(offset: number): string[] {
  const minutes = Math.round(Math.abs(offset));
  const sign = offset < 0 ? '-' : '+';
  const hours = String(Math.floor(minutes / 60));
  const rest = String(minutes % 60).padStart(2, '0');
  return [...new Set([hours, hours.padStart(2, '0')])].flatMap((hour) =>
    ['UTC', 'GMT'].map((zero) => `${zero}${sign}${hour}:${rest}`),
  );
}

/**
 * What finds a zone beside its label and description: its identifier as stored, today's name of a
 * zone the platform lists by an older one, and its offset in plain digits and signs, which some
 * locales write otherwise (`UTC−03:30`, `UTC+05.45`).
 */
export function toZoneKeywords({ id, offset }: Pick<TimeZoneEntry, 'id' | 'offset'>): string[] {
  const names = [id, currentNames.get(id)].filter((name) => name !== undefined);
  return [
    ...new Set(names.flatMap((name) => [name, toZoneLabel(name)])),
    ...(offset === null ? [] : writeOffset(offset)),
  ];
}
