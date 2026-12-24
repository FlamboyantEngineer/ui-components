// Which key presses are letters of a word the reader is typing to find an item of a collection.

import { isElement } from '../../utils/is-element.js';

/** The collections that move focus to the item whose text starts with what the reader types. */
const typeaheadSelector = ['grid', 'treegrid', 'tree', 'listbox', 'menu']
  .map((role) => `[role="${role}"]`)
  .join(', ');

/** How long, in milliseconds, a collection waits for the next letter of a word, as React Aria does. */
const wordTimeout = 1000;

/** The last letter typed in a collection. */
interface TypedLetter {
  event: KeyboardEvent;
  collection: Element;
  /** Whether it continues a word, so it is part of the search whether or not it finds an item. */
  isInWord: boolean;
}

/** Follows the words typed in the collections of one document. */
export interface TypedWord {
  /** Reads a press before anything handles it. */
  read: (event: KeyboardEvent) => void;
  /** Whether the press continues a word typed in a collection. */
  includes: (event: KeyboardEvent) => boolean;
  /** Ends the word: a shortcut answered the press, so no collection did. */
  end: () => void;
}

function isLetter(event: KeyboardEvent): boolean {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

function findCollection(event: KeyboardEvent): Element | null {
  const [target] = event.composedPath();
  return isElement(target) ? target.closest(typeaheadSelector) : null;
}

/**
 * Follows the words typed in `owner`'s collections. A collection claims a letter that finds an item
 * (its default is prevented) but says nothing of one that finds none, so a letter right after a
 * claimed one belongs to the same word, as does each one that follows it in time.
 */
export function createTypedWord(owner: Document): TypedWord {
  let last: TypedLetter | null = null;
  let timer: number | undefined;
  const end = () => {
    owner.defaultView?.clearTimeout(timer);
    last = null;
  };
  return {
    read(event) {
      // A modifier on its way to a capital is no letter, and ends no word.
      if (typeof event.key !== 'string' || event.key === 'Shift') return;
      const collection = isLetter(event) ? findCollection(event) : null;
      const previous = last;
      end();
      if (!collection) return;
      const isInWord =
        previous?.collection === collection &&
        (previous.isInWord || previous.event.defaultPrevented);
      // A space continues a word but starts none: it selects the focused item.
      if (event.key === ' ' && !isInWord) return;
      last = { event, collection, isInWord };
      timer = owner.defaultView?.setTimeout(end, wordTimeout);
    },
    includes: (event) => last?.event === event && last.isInWord,
    end,
  };
}
