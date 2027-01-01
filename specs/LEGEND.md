# Legend

A key to the colors and marks of a view, such as the layers of a map or the kinds of points on a canvas: each item a mark, its words and an optional value. Its marks and spacing are those of the [chart legend](CHART.md), whose items toggle series; a legend's items do nothing. The [Legend lab](../labs/legend.html) shows rows, a line and every mark.

## UIC-LEGEND-1 - List

### UIC-LEGEND-1.1 - Items

`Legend` shall render a `ui-legend` list (`<ul>`) named by `label` that takes `id`, `className` and a `ref`, with one `ui-legend__item` (`<li>`) per item in `items`, in order, keyed by its `id`. An item holds a `ui-legend__mark`, its `label` in `ui-legend__label` and, when given, its `value` in `ui-legend__value`, which publishes `data-muted` with `isValueMuted` for words in place of a number. The mark publishes `mark` as `data-mark`: `dot` (the default), `square`, `line`, `glyph` (the default with an `icon`, which it holds) or `none`; it is hidden from assistive technology, so the color is never the only sign and the words say what it stands for. An item's `color` is the measured property `--ui-legend-color` on its mark.

Implementation: `src/components/legend/legend.tsx`, `src/components/legend/legend-hooks.ts`, `src/components/legend/index.ts`, `src/index.ts`
Verification: `src/components/legend/legend.test.tsx`

### UIC-LEGEND-1.2 - Layout

`layout` (`rows` by default, or `line`) shall publish `data-layout`, and `isFullWidth` publishes `data-full-width`. The reference stylesheet sets rows as a grid of three columns: the marks centred in the first, level with the middle of their text's first line, the labels starting on one line and wrapping, and the values ending on one, strong or muted. Rows are as wide as they need, or with `data-full-width` as wide as the room. A `line` sets the items side by side, 12 pixels apart, wrapping to further lines where the room ends. Marks are 8 pixel dots or squares, a 14 pixel line, or the glyph in the small icon size, in the item's color or the text color.

Implementation: `src/components/legend/legend.tsx`, `labs/reference/legend.css`
Verification: `src/components/legend/legend.test.tsx`, `e2e/legend.spec.ts`

## Hooks

| Hook                | Kind      | Values                                   | Description                                        |
| ------------------- | --------- | ---------------------------------------- | -------------------------------------------------- |
| `ui-legend`         | root      |                                          | The list (`<ul>`), named by its label.             |
| `data-layout`       | attribute | `rows`, `line`                           | Rows aligned in columns, or items side by side.    |
| `data-full-width`   | attribute | `true`                                   | Rows as wide as the room.                          |
| `ui-legend__item`   | slot      |                                          | One item (`<li>`).                                 |
| `ui-legend__mark`   | slot      |                                          | The item's mark, hidden from assistive technology. |
| `data-mark`         | attribute | `dot`, `square`, `line`, `glyph`, `none` | On the mark: how the item is marked.               |
| `--ui-legend-color` | property  |                                          | On a mark with a color: the color, in CSS.         |
| `ui-legend__label`  | slot      |                                          | What the mark stands for.                          |
| `ui-legend__value`  | slot      |                                          | The item's value.                                  |
| `data-muted`        | attribute | `true`                                   | On the value: words in place of a number.          |
