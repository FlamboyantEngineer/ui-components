import { containsFocus } from '../../utils/composed-focus.js';
import { getOwnerWindow } from '../../utils/owner-window.js';

/** The pages that draw: those near the view, and those that keep only their text and overlay. */
export interface DrawnPages {
  /** Pages within a screen of the view; `null` when the platform cannot tell, so every page draws. */
  near: ReadonlySet<number> | null;
  /** Pages that left the view while they held the reader's focus or a part of the selection. */
  kept: ReadonlySet<number>;
}

const noPages: ReadonlySet<number> = new Set();

/** Nothing drawn, before the first report. */
export const undrawnPages: DrawnPages = { near: noPages, kept: noPages };

/**
 * Whether `element` holds the focus or a part of the selection. A page between the selection's two
 * ends counts, since Copy reads its text too.
 */
function holdsReader(element: Element): boolean {
  if (containsFocus(element)) return true;
  const selection = getOwnerWindow(element).getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return false;
  return selection.getRangeAt(0).intersectsNode(element);
}

/**
 * The drawn pages once `near` are the pages near the view: a page that drew and is no longer near
 * is kept while it holds the reader. Returns `previous` when nothing changes.
 */
export function settleDrawnPages(
  previous: DrawnPages,
  near: ReadonlySet<number> | null,
  elements: ReadonlyMap<number, HTMLElement>,
): DrawnPages {
  const drawn = near ? new Set([...(previous.near ?? noPages), ...previous.kept]) : noPages;
  const kept = [...drawn].filter((pageIndex) => {
    const element = elements.get(pageIndex);
    return element !== undefined && near?.has(pageIndex) !== true && holdsReader(element);
  });
  const isSame =
    near === previous.near &&
    kept.length === previous.kept.size &&
    kept.every((pageIndex) => previous.kept.has(pageIndex));
  return isSame ? previous : { near, kept: kept.length > 0 ? new Set(kept) : noPages };
}

/** Calls `check` when the focus or the selection moves in `owner`; returns the cleanup. */
export function watchReader(owner: Document, check: () => void): () => void {
  // Focus that moves on reports itself where it arrives.
  const onFocusOut = (event: FocusEvent) => {
    if (!event.relatedTarget) check();
  };
  owner.addEventListener('selectionchange', check);
  owner.addEventListener('focusin', check);
  owner.addEventListener('focusout', onFocusOut);
  return () => {
    owner.removeEventListener('selectionchange', check);
    owner.removeEventListener('focusin', check);
    owner.removeEventListener('focusout', onFocusOut);
  };
}
