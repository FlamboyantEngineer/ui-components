import type { Key } from '../core/props.js';
import { ListLayout, Rect, Size } from '../primitives/index.js';

interface Box {
  width: number;
  height: number;
}

/** The layout options read here: only a table's hold column widths. */
interface LayoutOptions {
  gap?: number | undefined;
  columnWidths?: ReadonlyMap<Key, number> | undefined;
}

interface LayoutContext {
  sizeChanged?: boolean | undefined;
  layoutOptions?: LayoutOptions | undefined;
}

/** What `keepMeasuredSizes` reads and replaces of a React Aria list or table layout. */
interface MeasuringLayout {
  virtualizer: {
    collection: {
      getItem: (key: Key) => { key: Key } | null;
      getFirstKey: () => Key | null;
      head?: { key: Key } | null;
    };
  } | null;
  getLayoutInfo(key: Key): { estimatedSize: boolean; rect: Box } | null;
  updateItemSize(key: Key, size: Box): boolean;
  update(context: LayoutContext): void;
}

type LayoutNodes = ListLayout<unknown>['rootNodes'];

/** Whether the item is among the nodes laid out, at any depth. */
function isLaidOut(nodes: LayoutNodes, key: Key): boolean {
  return nodes.some(
    (node) => node.layoutInfo.key === key || (node.children && isLaidOut(node.children, key)),
  );
}

/**
 * Makes a React Aria list or table layout find the place of an item wherever it is, and returns it
 * (UIC-PRIMITIVES-3.13). A virtualized collection draws its focused item always, also out of view,
 * and asks the layout for it and for the item a key moves to. React Stately 3.51 has two faults in
 * that: an item that rows added above it pushed out of the area laid out keeps its old place, and
 * is not drawn, so its focused element goes to another row; and an item beyond that area is not
 * looked for once the area, which is wider than the content, is as large as the content, though it
 * is not as high. Here the old place is forgotten, and the areas are compared by their edges. It
 * has no public seam for either; drop this when a pinned version mends both.
 */
export function keepItemsFindable<L extends object>(kept: L): L {
  if (kept instanceof ListLayout) mendItemLookup(kept);
  return kept;
}

function mendItemLookup(layout: ListLayout<unknown>): void {
  const update = layout.update.bind(layout);
  layout.update = (context) => {
    update(context);
    const nodes = layout['rootNodes'];
    for (const key of layout.virtualizer?.persistedKeys ?? []) {
      if (layout['layoutNodes'].has(key) && !isLaidOut(nodes, key))
        layout['layoutNodes'].delete(key);
    }
  };
  layout['ensureLayoutInfo'] = (key: Key): boolean => {
    if (layout['layoutNodes'].has(key) || !layout['lastCollection']) return false;
    if (!layout.virtualizer?.collection.getItem(key)) return false;
    const { width, height } = layout['contentSize'];
    if (layout['requestedRect'].containsRect(new Rect(0, 0, width, height))) return false;
    layout['requestedRect'] = new Rect(0, 0, Infinity, Infinity);
    layout['rootNodes'] = layout['buildCollection']();
    const content = layout['contentSize'];
    layout['requestedRect'] = new Rect(0, 0, content.width, content.height);
    return true;
  };
}

/** The key of what stands at the top of the content: a table's header, else the first item. */
function readTopKey(collection: { getFirstKey: () => Key | null; head?: { key: Key } | null }) {
  return collection.head?.key ?? collection.getFirstKey();
}

/**
 * Makes a React Aria list or table layout keep the heights it measured when the collection is
 * resized or a column is, and returns it. The layout throws them all away then and gives the rows
 * above the view their estimated height again, so other rows stand in the view although nothing
 * scrolled. The rows drawn are measured again at the new width; the ones out of view keep their
 * last height until they are drawn. It wraps the instance through the layout's public methods,
 * since library source extends no class (I1).
 */
export function keepMeasuredSizes<L extends MeasuringLayout>(kept: L): L {
  const layout: MeasuringLayout = kept;
  const measured = new Set<Key>();
  let columnWidths: LayoutOptions['columnWidths'];
  const updateItemSize = layout.updateItemSize.bind(layout);
  layout.updateItemSize = (key, size) => {
    measured.add(key);
    return updateItemSize(key, size);
  };
  /** Has every height read again, and every place worked out again from the heights kept. */
  const remeasure = () => {
    const collection = layout.virtualizer?.collection;
    if (!collection) return;
    for (const key of measured) {
      const info = collection.getItem(key) ? layout.getLayoutInfo(key) : null;
      if (info) info.estimatedSize = true;
      else measured.delete(key);
    }
    const top = readTopKey(collection);
    const rect = top === null ? undefined : layout.getLayoutInfo(top)?.rect;
    if (top === null || !rect) return;
    // An item that changes height invalidates the places from its top down, here all of them.
    updateItemSize(top, new Size(rect.width, rect.height + 1));
    updateItemSize(top, new Size(rect.width, rect.height));
  };
  const update = layout.update.bind(layout);
  layout.update = (context) => {
    const widths = context.layoutOptions?.columnWidths;
    const isResized = context.sizeChanged === true || widths !== columnWidths;
    // Compared by identity: a resize makes a new map.
    columnWidths = widths;
    if (!isResized || measured.size === 0) {
      update(context);
      return;
    }
    remeasure();
    update({
      ...context,
      // React Aria's table layout sets this itself when a column's width changed.
      get sizeChanged() {
        return false;
      },
      set sizeChanged(_value) {
        // The heights stay, so nothing is thrown away.
      },
    });
  };
  return kept;
}
