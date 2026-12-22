import {
  type ITableCollection,
  type Key,
  type ListLayout,
  type Size as LayoutSize,
  Size,
} from '../primitives/index.js';

type LayoutOptions = NonNullable<ConstructorParameters<typeof ListLayout>[0]>;
type LayoutContext<O extends LayoutOptions> = Parameters<ListLayout<unknown, O>['update']>[0];

/** The column widths a table's layout options carry, compared by identity. */
const readColumnWidths = (options: object | undefined) =>
  options && 'columnWidths' in options ? options.columnWidths : undefined;

/** The key of what stands at the top of the content: a table's header, else the first item. */
function readTopKey(collection: Iterable<unknown> & { getFirstKey: () => Key | null }) {
  const head = 'head' in collection ? (collection as ITableCollection<unknown>).head : undefined;
  return head?.key ?? collection.getFirstKey();
}

/**
 * Makes a React Aria list or table layout keep the heights it measured when the collection is
 * resized or a column is, and returns it. The layout throws them all away then and gives the rows
 * above the view their estimated height again, so other rows stand in the view although nothing
 * scrolled. The rows drawn are measured again at the new width; the ones out of view keep their
 * last height until they are drawn. It wraps the instance through the layout's public methods,
 * since library source extends no class (I1).
 */
export function keepMeasuredSizes<O extends LayoutOptions, L extends ListLayout<unknown, O>>(
  layout: L,
): L {
  const measured = new Set<Key>();
  let columnWidths: unknown;
  const updateItemSize = layout.updateItemSize.bind(layout);
  layout.updateItemSize = (key: Key, size: LayoutSize) => {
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
  layout.update = (context: LayoutContext<O>) => {
    const widths = readColumnWidths(context.layoutOptions);
    const isResized = context.sizeChanged === true || widths !== columnWidths;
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
  return layout;
}
