import type { Key } from '../core/props.js';

interface LayoutContext {
  layoutOptions?: object | undefined;
  itemSizeChanged?: boolean | undefined;
  layoutOptionsChanged?: boolean | undefined;
}

/** The place of an item a layout drew. */
interface DrawnItem {
  key: Key;
  parentKey: Key | null;
}

interface ViewArea {
  containsRect(area: ViewArea): boolean;
}

/** What `keepDrawnWhileHidden` reads and replaces of a React Aria layout. */
interface HidingLayout {
  virtualizer: {
    collection: object;
    size: { width: number; height: number };
    visibleRect: ViewArea;
  } | null;
  getVisibleLayoutInfos(rect: ViewArea): DrawnItem[];
  getLayoutInfo(key: Key): DrawnItem | null;
  update(context: LayoutContext): void;
}

/**
 * Makes a React Aria layout keep what it last drew while its scroller has no box, and returns it
 * (UIC-COLLECTIONS-1.8). A tab panel, a pane or a route a host hides with `display: none` measures 0
 * by 0, in which nothing is in view: every row would leave the document with the text, the menus
 * and the pictures it holds, and be built anew once shown. A change of size alone lays nothing out
 * then either, so no row takes a width of 0, and a table's columns keep their widths until the table
 * has measured itself again: rows measured in narrow columns would push others out. It wraps the
 * instance through the layout's public methods, since library source extends no class (I1).
 */
export function keepDrawnWhileHidden<L extends HidingLayout>(kept: L): L {
  const layout: HidingLayout = kept;
  let drawn: readonly DrawnItem[] = [];
  let collection: object | undefined;
  // The widths of a table's columns in view, and those it worked out for no width at all.
  let widths: unknown;
  let hiddenWidths: unknown;
  const isHidden = () => {
    const size = layout.virtualizer?.size;
    return size !== undefined && (size.width === 0 || size.height === 0);
  };
  const getVisible = layout.getVisibleLayoutInfos.bind(layout);
  layout.getVisibleLayoutInfos = (rect) => {
    // The layout may round the rectangle in place.
    const isView = layout.virtualizer !== null && rect.containsRect(layout.virtualizer.visibleRect);
    const infos = getVisible(rect);
    if (!isHidden()) {
      // A smaller rectangle looks an item up at a point.
      if (isView) drawn = infos;
      return infos;
    }
    // Parents come before what they hold; an item that went takes what it held with it.
    const shown = new Map<Key, DrawnItem>();
    const listed = drawn.map(({ key }) => layout.getLayoutInfo(key));
    for (const info of [...listed, ...infos]) {
      if (info && (info.parentKey === null || shown.has(info.parentKey))) shown.set(info.key, info);
    }
    return [...shown.values()];
  };
  /** The context with the widths the columns had in view, in place of those of a hidden table. */
  const withShownWidths = (context: LayoutContext): LayoutContext => {
    const options = context.layoutOptions;
    const next = options && 'columnWidths' in options ? options.columnWidths : undefined;
    // Before the first view there are none to keep: the scroller has yet to be measured.
    if (next !== undefined && widths !== undefined) {
      if (isHidden()) hiddenWidths = next;
      if (next === hiddenWidths)
        return { ...context, layoutOptions: { ...options, columnWidths: widths } };
    }
    if (!isHidden()) widths = next;
    return context;
  };
  const update = layout.update.bind(layout);
  layout.update = (context) => {
    const next = layout.virtualizer?.collection;
    const hasChanged =
      next !== collection || context.itemSizeChanged || context.layoutOptionsChanged;
    collection = next;
    const shown = withShownWidths(context);
    if (hasChanged || drawn.length === 0 || !isHidden()) update(shown);
  };
  return kept;
}
