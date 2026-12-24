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

/** Makes a date format; the platform's by default, a counting one in a test. */
export type DateFormatMaker = (
  locale: string,
  options: Intl.DateTimeFormatOptions,
) => Intl.DateTimeFormat;

const makePlatformFormat: DateFormatMaker = (locale, options) =>
  new Intl.DateTimeFormat(locale, options);

/**
 * A zone's strings in a locale at an instant: its generic name and offset text, `null` for a zone
 * the platform cannot read. The formats that write them are made, used and dropped.
 */
interface ZoneTexts {
  name: string;
  offsetText: string;
  /** The offset in minutes, read from the offset text where the locale's are read right, else a neutral one. */
  offset: number;
}

function describeOne(
  make: DateFormatMaker,
  { locale, id, at }: { locale: string; id: string; at: Date },
): ZoneTexts | null {
  if (id === '') return null;
  try {
    const name = make(locale, { timeZone: id, timeZoneName: 'longGeneric' });
    const offset = make(locale, { timeZone: id, timeZoneName: 'longOffset' });
    const offsetText = readPart(offset, at);
    return {
      name: readPart(name, at),
      offsetText,
      offset:
        (readsOffsets(locale) ? readOffset(offsetText) : null) ?? neutralOffset(make, { id, at }),
    };
  } catch {
    return null;
  }
}

/** The zones described for one locale and instant, by identifier. */
interface DescribedZones {
  key: string;
  texts: Map<string, ZoneTexts | null>;
}

/**
 * The zone strings of the last two locale and instant pairs described: describing again for one of
 * them makes no format, and no format outlives the call that made it.
 */
const described: DescribedZones[] = [];
const describedLimit = 2;

function describedFor(key: string): Map<string, ZoneTexts | null> {
  const found = described.find((entry) => entry.key === key);
  if (found) return found.texts;
  const texts = new Map<string, ZoneTexts | null>();
  described.unshift({ key, texts });
  described.length = Math.min(described.length, describedLimit);
  return texts;
}

/**
 * The minutes of a `GMT±hh:mm` offset text, or of a `GMT±hh:mm:ss` one as zones had before 1972,
 * `GMT` alone being zero; `null` when the text writes
 * its digits in another numbering system, which this does not read.
 */
export function readOffset(text: string): number | null {
  const match = /([+\-−])(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?/u.exec(text);
  if (!match) return /(?![0-9])\p{Nd}/u.test(text) ? null : 0;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0) + Number(match[4] ?? 0) / 60;
  return match[1] === '+' ? minutes : -minutes;
}

function readPart(format: Intl.DateTimeFormat, at: Date): string {
  return format.formatToParts(at).find((part) => part.type === 'timeZoneName')?.value ?? '';
}

/** Offsets whose texts show every way a locale may write one: minutes, and a minus. */
const offsetProbes = [
  { id: 'Asia/Kathmandu', minutes: 345 },
  { id: 'America/St_Johns', minutes: -210 },
] as const;
const probeInstant = new Date(Date.UTC(2026, 0, 15));
const readableLocales = new Map<string, boolean>();

/**
 * Whether `readOffset` reads a locale's offset texts right, checked once per locale on two zones:
 * Danish and Finnish write the minutes after a dot (`UTC+05.45`) and Basque a minus as an en dash,
 * which it would misread. Those locales take their offsets from a neutral text instead.
 */
function readsOffsets(locale: string): boolean {
  let reads = readableLocales.get(locale);
  if (reads === undefined) {
    reads = offsetProbes.every(({ id, minutes }) => {
      const format = makePlatformFormat(locale, { timeZone: id, timeZoneName: 'longOffset' });
      return readOffset(readPart(format, probeInstant)) === minutes;
    });
    readableLocales.set(locale, reads);
  }
  return reads;
}

/**
 * A zone's offset at `at`, read from its `en-US` offset text: the reader's own text writes the
 * minutes after a dot (Danish, Finnish), a minus as an en dash (Basque) or other digits.
 */
function neutralOffset(make: DateFormatMaker, { id, at }: { id: string; at: Date }): number {
  try {
    const format = make('en-US', { timeZone: id, timeZoneName: 'longOffset' });
    return readOffset(readPart(format, at)) ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Describes each zone at `at`: its offset then, which daylight saving time and half- or
 * quarter-hour offsets change, its offset text and its generic name in `locale`. Without `at`, the
 * zones carry only their names. A zone the platform cannot read is left out. The strings of the
 * last two locale and instant pairs are kept, so describing again for one of them only reads
 * them; the formats that write the strings are dropped once used.
 */
export function describeZones(
  ids: readonly string[],
  {
    locale,
    at,
    make = makePlatformFormat,
  }: { locale: string; at: Date | null; make?: DateFormatMaker | undefined },
): TimeZoneEntry[] {
  const instant = at ?? new Date(0);
  const texts = describedFor(`${locale}\u0000${instant.getTime()}`);
  const entries: TimeZoneEntry[] = [];
  for (const id of new Set(ids)) {
    let zone = texts.get(id);
    if (zone === undefined) {
      zone = describeOne(make, { locale, id, at: instant });
      texts.set(id, zone);
    }
    if (!zone) continue;
    if (!at) {
      entries.push({ id, offset: null, offsetText: '', name: zone.name });
      continue;
    }
    entries.push({ id, offset: zone.offset, offsetText: zone.offsetText, name: zone.name });
  }
  return entries;
}

/** How many zones one slice describes: about 10 ms of formats on a laptop. */
const sliceSize = 50;

/**
 * Describes the zones into the memory `describeZones` reads, one slice at a time with a pause for
 * the page between slices, so the 800 or so formats a full list takes never block it at once. It
 * stops when `signal` aborts; the list then describes what is left when it is built.
 */
export async function describeZonesInSlices(
  ids: readonly string[],
  options: { locale: string; at: Date | null; signal: AbortSignal; make?: DateFormatMaker },
): Promise<void> {
  const { signal, ...describing } = options;
  for (let start = 0; start < ids.length; start += sliceSize) {
    if (signal.aborted) return;
    describeZones(ids.slice(start, start + sliceSize), describing);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  }
}

/** Zones in offset order, west to east, then by identifier; zones without an offset keep theirs. */
export function sortZones(entries: readonly TimeZoneEntry[]): TimeZoneEntry[] {
  return [...entries].sort(
    (a, b) => (a.offset ?? 0) - (b.offset ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
