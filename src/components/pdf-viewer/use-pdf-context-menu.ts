'use client';

import { type MouseEvent, type RefObject, useCallback } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { copyText } from '../../utils/clipboard.js';
import { useLatest } from '../../utils/use-latest.js';
import { useMenuController } from '../context-menu/context-menu.js';
import type { MenuEntry } from '../menu/menu.js';
import { type MenuActionIcons, resolveActionIcon } from '../menu/menu-action-icons.js';
import {
  locateEvent,
  locateRange,
  type PdfPagePoint,
  type PdfSelection,
  readSelectedRange,
} from './page-geometry.js';
import type { PdfTextContent, PdfViewport } from './pdf-engine.js';
import type { LoadedPdf } from './use-pdf-document.js';

interface UsePdfContextMenuOptions<
  V extends PdfViewport = PdfViewport,
  C extends PdfTextContent = PdfTextContent,
> {
  loaded: LoadedPdf<V, C> | null;
  /** CSS pixels per point. */
  scale: number;
  scrollerRef: RefObject<HTMLElement | null>;
  elements: RefObject<ReadonlyMap<number, HTMLElement>>;
  getSelectionMenuItems?: ((selection: PdfSelection<V>) => readonly MenuEntry[]) | undefined;
  getPageMenuItems?: ((target: PdfPagePoint<V>) => readonly MenuEntry[]) | undefined;
  menuIcons?: PdfMenuIcons | undefined;
}

/** The viewer's own context menu action: Copy, over a selection. */
export type PdfMenuAction = 'copy';

/** Icons for the viewer's own menu actions, by action; Copy has none by default. */
export type PdfMenuIcons = MenuActionIcons<PdfMenuAction>;

/** Copy, then the caller's entries when the selection can be placed on a page. */
function listSelectionEntries<V extends PdfViewport, C extends PdfTextContent>(
  options: UsePdfContextMenuOptions<V, C>,
  { text, range }: { text: string; range: Range },
  copyLabel: string,
): MenuEntry[] {
  const { loaded, scale, elements, getSelectionMenuItems } = options;
  const copy: MenuEntry = {
    id: 'copy',
    label: copyLabel,
    icon: resolveActionIcon(options.menuIcons, 'copy'),
    onAction: () => void copyText(text, { owner: range.commonAncestorContainer }),
  };
  const located = locateRange(range, elements.current, scale);
  const viewport = located ? loaded?.getViewport(located.pageIndex, scale) : undefined;
  if (!located || !viewport || !getSelectionMenuItems) return [copy];
  return [copy, ...getSelectionMenuItems({ ...located, text, viewport })];
}

/** The caller's entries for the spot on a page the pointer is over. */
function listPageEntries<V extends PdfViewport, C extends PdfTextContent>(
  { loaded, scale, elements, getPageMenuItems }: UsePdfContextMenuOptions<V, C>,
  event: MouseEvent<HTMLElement>,
): readonly MenuEntry[] {
  const located = locateEvent(event, { view: loaded, elements: elements.current, scale });
  return located && getPageMenuItems ? getPageMenuItems(located.point) : [];
}

/**
 * The document's context menu: a secondary click never opens the browser's menu over the pages.
 * Over a selection inside the viewer it offers Copy and the caller's selection entries; elsewhere on
 * a page, the caller's page entries; with no entries, nothing opens.
 */
export function usePdfContextMenu<V extends PdfViewport, C extends PdfTextContent>(
  options: UsePdfContextMenuOptions<V, C>,
) {
  const controller = useMenuController();
  const strings = useText(commonStrings, contentStrings);
  const latest = useLatest(options);
  const onContextMenu = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      // A menu of the caller's own content has already answered the gesture.
      if (event.defaultPrevented) return;
      event.preventDefault();
      const scroller = latest.current.scrollerRef.current;
      const selection = scroller ? readSelectedRange(scroller) : null;
      const entries = selection
        ? listSelectionEntries(latest.current, selection, strings.copy)
        : listPageEntries(latest.current, event);
      if (entries.length > 0)
        controller.open({ x: event.clientX, y: event.clientY }, { items: entries });
    },
    [controller, latest, strings.copy],
  );
  return { controller, onContextMenu };
}
