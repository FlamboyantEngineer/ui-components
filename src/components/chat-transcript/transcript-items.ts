import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ChatDateSeparator } from './chat-date-separator.js';
import { ChatTypingIndicator } from './chat-typing-indicator.js';
import { ChatUnreadDivider } from './chat-unread-divider.js';
import { explicitTranscriptKey, takeTranscriptKey } from './take-transcript-key.js';

/** One child of the transcript: a message, or a part between messages such as a separator. */
export interface TranscriptItem {
  /** The child's `id`, else its React key, else its position: how the transcript finds it. */
  key: string;
  /** Stable identity for reconciliation, measurement and arrival tracking, independent of address collisions. */
  identity: string;
  node: ReactNode;
  /**
   * The child is one of the family's parts between messages (a date separator, the unread divider,
   * the typing indicator), so it is known not to be a message before it ever mounts.
   */
  isPart: boolean;
}

/** What changed in the children since the last commit. */
export interface TranscriptChange {
  /** No message survived (or nothing was there before the first commit): a fresh conversation. */
  isReset: boolean;
  /** Keys added after the first surviving message: what arrived. */
  arrivals: string[];
  /** Keys added before the first surviving message: older history. */
  older: string[];
}

/** The family's components that sit between messages. */
const partTypes: ReadonlySet<unknown> = new Set([
  ChatDateSeparator,
  ChatUnreadDivider,
  ChatTypingIndicator,
]);

/** An explicit id or React key has priority over any generated positional key. */
function readKey(child: ReactNode): string | null {
  if (!isValidElement(child)) return null;
  const { id } = child.props as { id?: unknown };
  return typeof id === 'string' && id !== '' ? id : child.key;
}

/** The transcript's children, flattened, each with a key unique among them. */
export function collectTranscriptItems(children: ReactNode): TranscriptItem[] {
  const items: TranscriptItem[] = [];
  const used = new Set<string>();
  const fallbacks: TranscriptItem[] = [];
  const repeats = new Map<string, number>();
  let unkeyed = 0;
  function collect(child: ReactNode) {
    if (child === null || child === undefined || typeof child === 'boolean') return;
    if (isValidElement(child) && child.type === Fragment) {
      Children.forEach((child.props as { children?: ReactNode }).children, collect);
      return;
    }
    const key = readKey(child);
    const position = items.length;
    const item = {
      key: key ?? `#${position}`,
      identity: key === null ? `#position:${unkeyed++}` : explicitTranscriptKey(key),
      node: child,
      isPart: isValidElement(child) && partTypes.has(child.type),
    };
    if (key === null || used.has(key)) {
      if (key !== null) {
        item.key = `${key}#${position}`;
        const occurrence = (repeats.get(key) ?? 0) + 1;
        repeats.set(key, occurrence);
        item.identity = `#repeat:${occurrence}:${key}`;
      }
      fallbacks.push(item);
    } else {
      used.add(key);
    }
    items.push(item);
  }
  Children.forEach(children, collect);
  for (const item of fallbacks) item.key = takeTranscriptKey(item.key, used);
  return items;
}

/** Only generated ids and explicit keys beginning with the private prefix need translation. */
export function indexTranscriptAliases(items: readonly TranscriptItem[]) {
  const byId = new Map<string, string>();
  const byKey = new Map<string, string>();
  for (const item of items) {
    if (item.identity === item.key) continue;
    byId.set(item.key, item.identity);
    byKey.set(item.identity, item.key);
  }
  return { byId, byKey };
}

/**
 * Sorts the keys that are new since `previous` into arrivals and older history, around the first
 * message that survived. A part that survived (`isPart`), such as the separator of a day both
 * lists share, places nothing: history loaded under it is still older history, and a list that
 * kept only its parts shows another conversation.
 */
export function diffTranscriptKeys(
  previous: readonly string[] | null,
  next: readonly string[],
  isPart: (key: string) => boolean = () => false,
): TranscriptChange {
  if (previous === null) return { isReset: true, arrivals: [], older: [] };
  const before = new Set(previous);
  const isNew = (key: string) => !before.has(key);
  // Nothing but parts came before, so there was no conversation to replace: what is new arrived.
  if (previous.every(isPart)) return { isReset: false, arrivals: next.filter(isNew), older: [] };
  const firstSurvivor = next.findIndex((key) => before.has(key) && !isPart(key));
  if (firstSurvivor === -1) return { isReset: true, arrivals: [], older: [] };
  return {
    isReset: false,
    arrivals: next.slice(firstSurvivor + 1).filter(isNew),
    older: next.slice(0, firstSurvivor).filter(isNew),
  };
}
