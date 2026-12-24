import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ChatDateSeparator } from './chat-date-separator.js';
import { ChatTypingIndicator } from './chat-typing-indicator.js';
import { ChatUnreadDivider } from './chat-unread-divider.js';

/** One child of the transcript: a message, or a part between messages such as a separator. */
export interface TranscriptItem {
  /** The child's `id`, else its React key, else its position: how the transcript finds it. */
  key: string;
  node?: ReactNode;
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

/** The child's own key: its `id` prop, else its React key, else its position. */
function readKey(child: ReactNode, index: number): string {
  if (!isValidElement<{ id?: unknown }>(child)) return `#${index}`;
  const { id } = child.props;
  if (typeof id === 'string' && id !== '') return id;
  return child.key ?? `#${index}`;
}

/** Adds the children to `items`, flattening fragments so each child draws one element. */
function collectInto(children: ReactNode, items: TranscriptItem[], used: Set<string>) {
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === 'boolean') return;
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
      collectInto(child.props.children, items, used);
      return;
    }
    let key = readKey(child, items.length);
    // A repeated key keeps the first child's identity; later ones are told apart by position.
    if (used.has(key)) key = `${key}#${items.length}`;
    while (used.has(key)) key = `#${key}`;
    used.add(key);
    items.push({ key, node: child, isPart: isValidElement(child) && partTypes.has(child.type) });
  });
}

/** The transcript's children, flattened, each with a key unique among them. */
export function collectTranscriptItems(children: ReactNode): TranscriptItem[] {
  const items: TranscriptItem[] = [];
  collectInto(children, items, new Set());
  return items;
}

/** Record the order and its dividers in one pass. Only messages take part in arrival tracking. */
export function collectTranscriptKeys(items: readonly TranscriptItem[]) {
  const keys: string[] = [];
  const dividers: string[] = [];
  for (const item of items) {
    keys.push(item.key);
    if (item.isPart) dividers.push(item.key);
  }
  return { keys, dividers };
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
  isPart?: (key: string, prior: boolean) => boolean,
): TranscriptChange {
  if (previous === null) return { isReset: true, arrivals: [], older: [] };
  // A message can take the old id of a divider. Compare each side in its own namespace.
  const before = new Set(isPart ? previous.filter((key) => !isPart(key, true)) : previous);
  const after = isPart ? next.filter((key) => !isPart(key, false)) : next;
  const isNew = (key: string) => !before.has(key);
  // Nothing but parts came before, so there was no conversation to replace: what is new arrived.
  if (before.size === 0) return { isReset: false, arrivals: [...after], older: [] };
  const firstSurvivor = after.findIndex((key) => before.has(key));
  if (firstSurvivor === -1) return { isReset: true, arrivals: [], older: [] };
  return {
    isReset: false,
    arrivals: after.slice(firstSurvivor + 1).filter(isNew),
    older: after.slice(0, firstSurvivor).filter(isNew),
  };
}
