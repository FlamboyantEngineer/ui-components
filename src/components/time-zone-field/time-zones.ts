// The time zones a time zone field offers, each described at a reference instant
// (specs/TIME-ZONE-FIELD.md).

/** A zone as the field lists it. */
export interface TimeZoneEntry {
  /** The IANA identifier, as given: the stored value. */
  id: Key;
  /** Its offset from UTC at the reference instant, in minutes, or `null` without one. */
  offset: number | null;
  /** The offset in the locale, such as `GMT+05:30`, or empty without a reference instant. */
  offsetText: string;
  /** The zone's generic name in the locale, such as `India Standard Time`, when it has one. */
  name: string;
}

type Key = string;

/** Every zone the platform lists, with `UTC`, which some platforms leave out. */
export function listPlatformZones(): string[] {
  const zones =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return zones.includes('UTC') ? zones : ['UTC', ...zones];
}

let listedZones: ReadonlySet<string> | null = null;
/** Identifiers outside the platform's list (aliases, unknown values), as the platform read them. */
const readZones = new Map<string, boolean>();
const readZonesLimit = 256;

/**
 * Whether `id` is a time zone the platform reads: a listed zone by lookup, any other identifier
 * (an alias, or a value that is no zone) by trying it once, the answer kept.
 */
export function isTimeZone(id: string): boolean {
  if (id === '') return false;
  listedZones ??= new Set(listPlatformZones());
  if (listedZones.has(id)) return true;
  const known = readZones.get(id);
  if (known !== undefined) return known;
  let isZone = true;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: id });
  } catch {
    isZone = false;
  }
  if (readZones.size >= readZonesLimit) readZones.clear();
  readZones.set(id, isZone);
  return isZone;
}

interface ZoneFormats {
  /** The generic name, such as `India Standard Time`. */
  name: Intl.DateTimeFormat;
  /** The offset text in the locale, such as `GMT+05:30`. */
  offset: Intl.DateTimeFormat;
}

/** A zone's formats by locale and identifier, `null` for one the platform cannot read. */
const zoneFormats = new Map<string, ZoneFormats | null>();

/** The formats that describe a zone in a locale, made once and kept. */
function formatsOf(locale: string, id: string): ZoneFormats | null {
  const key = `${locale}\u0000${id}`;
  let formats = zoneFormats.get(key);
  if (formats === undefined) {
    formats = createZoneFormats(locale, id);
    zoneFormats.set(key, formats);
  }
  return formats;
}

function createZoneFormats(locale: string, id: string): ZoneFormats | null {
  if (id === '') return null;
  try {
    return {
      name: new Intl.DateTimeFormat(locale, { timeZone: id, timeZoneName: 'longGeneric' }),
      offset: new Intl.DateTimeFormat(locale, { timeZone: id, timeZoneName: 'longOffset' }),
    };
  } catch {
    return null;
  }
}

/** The locales whose zone formats are being or have been made ahead of need. */
const warmedLocales = new Set<string>();

/**
 * Makes the formats of `ids` in `locale` ahead of need, a few zones at a time while the browser is
 * idle, so the list's first open only formats. Once per locale; does nothing where the platform
 * has no idle callback.
 */
export function warmZoneFormats(ids: readonly string[], locale: string): void {
  if (typeof requestIdleCallback !== 'function' || warmedLocales.has(locale)) return;
  warmedLocales.add(locale);
  let next = 0;
  const work = (deadline: IdleDeadline) => {
    while (next < ids.length && deadline.timeRemaining() > 1) {
      formatsOf(locale, ids[next] ?? '');
      next += 1;
    }
    if (next < ids.length) requestIdleCallback(work);
  };
  requestIdleCallback(work);
}

/**
 * The minutes of a `GMT±hh:mm` offset text, `GMT` alone being zero; `null` when the text writes
 * its digits in another numbering system, which this does not read.
 */
export function readOffset(text: string): number | null {
  const match = /([+\-−])(\d{1,2})(?::?(\d{2}))?/u.exec(text);
  if (!match) return /(?![0-9])\p{Nd}/u.test(text) ? null : 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return match[1] === '+' ? minutes : -minutes;
}

function readPart(format: Intl.DateTimeFormat, at: Date): string {
  return format.formatToParts(at).find((part) => part.type === 'timeZoneName')?.value ?? '';
}

/** A zone's offset at `at` read from its offset text, or from a neutral text when it has to be. */
function offsetAt(id: string, offsetText: string, at: Date): number {
  const offset = readOffset(offsetText);
  if (offset !== null) return offset;
  const neutral = formatsOf('en-US', id);
  return neutral ? (readOffset(readPart(neutral.offset, at)) ?? 0) : 0;
}

/**
 * Describes each zone at `at`: its offset then, which daylight saving time and half- or
 * quarter-hour offsets change, its offset text and its generic name in `locale`. Without `at`, the
 * zones carry only their names. A zone the platform cannot read is left out. Each zone's formats
 * are made once per locale and kept, so describing again, at another instant or for another
 * field, only formats.
 */
export function describeZones(
  ids: readonly string[],
  locale: string,
  at: Date | null,
): TimeZoneEntry[] {
  const entries: TimeZoneEntry[] = [];
  for (const id of new Set(ids)) {
    const formats = formatsOf(locale, id);
    if (!formats) continue;
    const name = readPart(formats.name, at ?? new Date(0));
    if (!at) {
      entries.push({ id, offset: null, offsetText: '', name });
      continue;
    }
    const offsetText = readPart(formats.offset, at);
    entries.push({ id, offset: offsetAt(id, offsetText, at), offsetText, name });
  }
  return entries;
}

/** Zones in offset order, west to east, then by identifier; zones without an offset keep theirs. */
export function sortZones(entries: readonly TimeZoneEntry[]): TimeZoneEntry[] {
  return [...entries].sort(
    (a, b) => (a.offset ?? 0) - (b.offset ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
