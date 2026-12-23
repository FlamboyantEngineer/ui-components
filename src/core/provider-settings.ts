import { getDateTimeFormat } from '../utils/intl-format.js';
import { warnInDevelopment } from '../utils/warn-in-development.js';

// A host takes its locale and time zone from a cookie, a user record or the server's environment.
// One `Intl` does not take would throw in whichever component formats first, so each is checked
// where it enters.

/** Whether `Intl` takes the setting `read` hands it. */
function isTaken(read: () => void): boolean {
  try {
    read();
    return true;
  } catch {
    return false;
  }
}

/**
 * The host's locale with its underscores as hyphens (`en_US`), or `undefined` for none and for one
 * that is no BCP 47 locale (`C`), which development builds name once.
 */
export function readLocale(locale: string | undefined): string | undefined {
  if (!locale) return undefined;
  const tag = locale.replaceAll('_', '-');
  if (isTaken(() => Intl.getCanonicalLocales(tag))) return tag;
  warnInDevelopment(
    `UiProvider ignores locale "${locale}": it is no BCP 47 locale, such as "en-US".`,
  );
  return undefined;
}

/** The zones refused so far, so a component given one does not have `Intl` throw on every render. */
const refusedZones = new Set<string>();

/**
 * The host's time zone, or `undefined` for none and for one that does not exist, which development
 * builds name once.
 */
export function readTimeZone(timeZone: string | undefined): string | undefined {
  if (!timeZone || refusedZones.has(timeZone)) return undefined;
  if (isTaken(() => getDateTimeFormat('en', { timeZone }))) return timeZone;
  refusedZones.add(timeZone);
  warnInDevelopment(
    `Ignored timeZone "${timeZone}": it is no IANA time zone, such as "Europe/Paris".`,
  );
  return undefined;
}
