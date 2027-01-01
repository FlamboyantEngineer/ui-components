# Chart

The chart family draws data as accessible SVG with no charting dependency, on the library's scales ([SCALES.md](SCALES.md)). `BarChart`, `LineChart` and `DonutChart` draw complete charts; `Chart` is the frame they share, which a host also wraps around its own drawing; `ChartAxis` and `ChartLegend` are the axis and the legend they draw with. Every chart is a named figure described by a text summary, every drawn value is a named, focusable point with a tooltip, and a toggle shows the values as a table instead. Series colors are color slots: each series publishes its position (`data-series`) and an optional tone (`data-tone`), and the host stylesheet maps them to colors; the library never writes a color.

## UIC-CHART-1 - Chart frame

### UIC-CHART-1.1 - Parts

`Chart` shall render a `ui-chart` element holding a `ui-chart__header` with the visible `label` in a `ui-chart__title` slot, when given, and the `ui-chart__view-toggle`; then the summary in a `ui-chart__summary` slot; then, in the chart view, the `legend` (such as a [ChartLegend](#uic-chart-2---legend)) and the drawing (`children`) in a `ui-chart__body` slot. A `label` that renders nothing (`null`, `undefined`, a boolean or an empty string) draws no title, and the figure is named by `aria-label` or `aria-labelledby` instead; `0` draws a title.

Implementation: `src/components/chart/chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-1.2 - Summary

`summary` shall describe the chart (`aria-describedby`), before any `aria-describedby` of the caller's. By default the summary is visually hidden and only assistive technology reads it; `showSummary` shows it.

Implementation: `src/components/chart/chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-1.3 - Table view

The view toggle shall be a toggle button named by the provider's `showAsTable` string beside the decorative built-in `table` glyph. Pressing it switches between the chart view and the table view and publishes `data-view` (`chart` or `table`) on the root. The view is controlled with `view` and `onViewChange` or uncontrolled from `defaultView` (`chart` by default). The table view replaces the legend and the drawing with a [Prose Table](PROSE-TABLE.md) carrying `ui-chart__table`, named by the chart's name, whose `table.columns` head its columns and whose `table.rows` fill its rows, the first cell of each row heading it. With more than 100 rows it is a virtualized [Table](TABLE.md) instead ([UIC-TABLE-7.3](TABLE.md#uic-table-73---virtualization)), with the same class, name, columns and row headings, which draws only the rows in view, so the values of a long series open as fast as a short one's; the reference stylesheet bounds its height and it scrolls. `table` may be a function returning them, which the chart calls only while the table view shows, once for each function it is given. The library's own charts write their table again only when their data, their formatting or their column names change, not on every render.

Implementation: `src/components/chart/chart.tsx`, `src/components/chart/chart-value-table.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/chart.test.tsx`, `src/components/chart/chart-value-table.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-1.4 - Hooks and caller attributes

`Chart` and every chart built on it shall carry the hooks below, append the caller's `className`, and forward `id`, `ref` and caller `data-*` attributes to the root; caller attributes never replace a hook attribute. `isEmpty` publishes `data-empty` on the root. `BarChart`, `LineChart`, `DonutChart`, `ScatterChart` and `CalendarHeatmap` render `Chart` with their own root class (`ui-bar-chart`, `ui-line-chart`, `ui-donut-chart`, `ui-scatter-chart`, `ui-calendar-heatmap`) alongside `ui-chart`.

Implementation: `src/components/chart/chart.tsx`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `src/components/chart/bar-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-1.5 - Derivations

`BarChart` and `LineChart` shall build their table only while the table view shows, from every series (hidden ones included) as they are at that render, so a chart that is drawn never orders or writes table cells. Their value scale, layout and placed references are kept while their own inputs are unchanged (the shown series, the box size, the value bounds, the format options and formatters, the time zone and the locale), and the drawing skips its render when none of its inputs changed, as when only the summary, the label or the legend's presentation does. A changed input, including a new locale, time zone, format option or formatter, derives them again; nothing is cached beyond the inputs of the latest render.

Implementation: `src/components/chart/chart.tsx`, `src/components/chart/bar-chart-model.ts`, `src/components/chart/line-chart-model.ts`, `src/components/chart/chart-references.tsx`, `src/components/chart/chart-legend.tsx`
Verification: `src/components/chart/chart-derivation.test.tsx`

## UIC-CHART-2 - Legend

### UIC-CHART-2.1 - Series toggles

`ChartLegend` shall render a `ui-chart-legend` toolbar named by the provider's `chartLegend` string (or the caller's `aria-label` or `aria-labelledby`) holding one `ui-chart-legend__item` toggle button per entry of `items`, with a decorative `ui-chart-legend__swatch` and the item's label in `ui-chart-legend__label`. Each item and its swatch publish `data-series` (the item's position in `items`) and `data-tone` when the item has a tone. An item is pressed (`aria-pressed`, `data-selected`) while its series is shown; pressing it hides or shows the series. Numeric and text series IDs with the same spelling shall remain distinct, including after reordering. The hidden series are controlled with `hiddenKeys` and `onHiddenKeysChange` or uncontrolled from `defaultHiddenKeys`. The charts draw a legend when there is more than one series or while one of their series is hidden (bar and line), so a series left hidden when the others go can still be shown again, or always (donut); `showLegend` overrides that, and their own `hiddenKeys`, `defaultHiddenKeys` and `onHiddenKeysChange` control which series they draw.

Implementation: `src/components/chart/chart-legend.tsx`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `src/components/chart/bar-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-2.2 - One series stays shown

The legend shall keep at least one series shown: pressing the item of the only shown series leaves it shown.

Implementation: `src/components/chart/chart-legend.tsx`
Verification: `src/components/chart/chart.test.tsx`

### UIC-CHART-2.3 - Keyboard

The legend shall take one tab stop, and the arrow keys move focus between its items, as a toolbar does.

Implementation: `src/components/chart/chart-legend.tsx`
Verification: `src/components/chart/chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-2.4 - In-plot legends

`ChartLegendPlacement` accepts `above`, `top-start`, `top-end`, `bottom-start` or `bottom-end`. Pass `legendPlacement` to a Chart frame, bar, line, donut or scatter chart to position its legend. The default is `above`. In the reference theme a corner legend moves above its plot when the plot width is 24rem or less. A plot runs left to right in every reading direction (UIC-CHART-3.1), so start is its left corner and end its right corner, whatever the text direction: the corner chosen for the data stays clear of it.

`ChartLegendItem.swatch` and the legend-wide `swatch` default accept `line`, `dashed` or `band`. A visible item's hover or focus and a restored item call `onHighlight(id)`. Line charts draw the highlighted series last within the line and point layers, preserving its original series color and keyboard traversal order.

`ChartLegend` accepts `orientation`, `horizontal` by default or `vertical`, which lays its items out in a column and moves focus between them with the up and down arrows.

A linked chart channel opts in with `legend: { labels }`. The keys of `LinkedChartLegend.labels` are the `LinkedChartLayer` values `measured`, `reference`, `envelope`, `baseline` and `threshold`. The channel shows a toggle for each named layer with data, defaulting to the top-end corner. Per-channel `hiddenKeys`, `defaultHiddenKeys` and `onHiddenKeysChange` control visibility. The envelope stays below the lines. The plot keeps its scale, fixed points, and measurements as visibility changes.

Implementation: `src/components/chart/plot-with-legend.tsx`, `src/components/chart/chart-legend.tsx`, `src/components/chart/linked-legend.tsx`, `src/components/chart/line-chart.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/linked-legend.test.tsx`, `src/components/chart/line-chart.test.tsx`, `e2e/chart-measurements.spec.ts`

## UIC-CHART-3 - Axis

### UIC-CHART-3.1 - Parts

`ChartAxis` shall render a `ui-chart-axis` SVG group, hidden from assistive technology, publishing `position` in `data-position`: `bottom` draws a `ui-chart-axis__line` along x at y `offset` from one end of `range` to the other, and `left` along y at x `offset`. For each of `ticks` (from a library scale) it draws a `ui-chart-axis__tick` mark 4 pixels outward and a `ui-chart-axis__label` text 8 pixels outward, centred under a bottom axis and outside a left one, against the line. A drawing runs left to right in every reading direction, so the group sets `direction="ltr"`: in right-to-left reading the labels keep their side and a minus sign still leads its number. The names a linked chart writes beside its points, differentials and shared axes do the same; reference labels alone mirror (UIC-CHART-9.1). Numeric and text tick values with the same spelling retain distinct marks, labels and grid lines when reordered.

Implementation: `src/components/chart/chart-axis.tsx`
Verification: `src/components/chart/chart.test.tsx`

### UIC-CHART-3.2 - Grid lines

With `gridLength`, the axis shall also draw a `ui-chart-axis__grid` line from each tick across the drawing, that long: up from a bottom axis and to the right of a left one.

Implementation: `src/components/chart/chart-axis.tsx`
Verification: `src/components/chart/chart.test.tsx`, `e2e/chart.spec.ts`

## UIC-CHART-4 - Drawn values

### UIC-CHART-4.1 - Color slots

Each drawn value and series mark (bars, lines, areas, points and slices, their legend items and the tooltip's swatch) shall publish `data-series`, the position of its series in the chart's `series` (or `segments`), which stays the same when other series are hidden, and `data-tone` when the series has a `tone` (`neutral`, `info`, `success`, `warning` or `danger`). The library sets no color. A chart's series take either a tone or their color slot, not some of each: a stylesheet's tones and slots may share a color. The reference stylesheet cycles its eight category colors: position 8 takes the color of 0, 9 that of 1, and so on through the first 64 positions.

Implementation: `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`, `src/components/chart/chart-points.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/bar-chart.test.tsx`, `src/components/chart/line-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.2 - Named values

Each drawn value shall be an image (`role="img"`) named by the provider's `chartValue` string from its series' label, its category or x value and its formatted value (`Apples, March: 42`), or, in a donut, by `donutSegment` (`Apples: 60, 50%`). Values are formatted for the locale with `formatOptions`. The drawing (`ui-chart__plot`) is an SVG group.

Implementation: `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/bar-chart.test.tsx`, `src/components/chart/line-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.3 - Keyboard

The drawn values shall take one tab stop, on the first value or the last one focused. The left and right arrow keys move focus to the previous and next value of the same series (the up and down arrow keys for a horizontal bar chart, whose categories run down), the up and down arrow keys (left and right for a horizontal bar chart) move to the value of the previous and next drawn series nearest along the shared axis (a bar's category; a line point's read x, a number or a time, so unevenly sampled series and series over different ranges meet at the same x rather than at the same position), and Home and End move to the first and last value of the series. A donut's slices form one series. Keys held with Alt, Control or Meta, and keys of an input method composition, are left to the browser and the host (Alt+ArrowLeft and Cmd+ArrowLeft go back).

When two points in the target series are equally close, the first in input order wins.

Each drawn value is identified by its series' typed `id` (numeric and text ids of one spelling stay apart) and its place along the series: a bar by its category, counting repeated category names in order, a line point by its read x, counting repeated coordinates in order, and a donut slice by its segment's `id` alone. The tab stop, focus, the active value and its tooltip stay on that value while series or segments reorder or values are added or removed elsewhere, while `data-series` keeps following the series' current position (its color slot). When the value goes, the tab stop falls back to the first value and focus is not moved.

Implementation: `src/components/chart/chart-points.tsx`, `src/components/chart/chart-point-keys.ts`
Verification: `src/components/chart/chart-points.test.tsx`, `src/components/chart/bar-chart.test.tsx`, `src/components/chart/line-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.4 - Tooltip

Hovering, focusing or tapping a drawn value shall publish `data-active` on it and open a [Tooltip](TOOLTIP.md) panel pointing at it, carrying `ui-chart__tooltip`, that shows the value's category or x value in `ui-chart__tooltip-title` (not for a donut), a `ui-chart__tooltip-swatch` with the series' color slot, the series' label in `ui-chart__tooltip-label` and the formatted value in `ui-chart__tooltip-value` (with its share, for a donut, joined by the provider's `donutValue` string: `60 (50%)`). The tooltip closes when the pointer leaves, when focus leaves, and on Escape wherever focus is (a tooltip opened by hover included); that Escape goes no further, so it does not also close a surface around the chart. A composing Escape (cancelling an input method candidate in a field anywhere on the page) belongs to the input method: it leaves the tooltip open and goes on. When the active value leaves the chart (its series hidden, its value made unreadable or removed), its tooltip closes and gives up its Escape and the element it pointed at; no empty tooltip stays, and the value does not reopen it if it comes back. Each drawn value's name and geometry shall be worked out once per drawing (the series, the formatters and the plot size), and the plot's handlers shall be shared by its values rather than attached to each, so hovering or focusing a value renders again only the values whose active or tab-stop state changes and writes only the tooltip's text.

Implementation: `src/components/chart/chart-points.tsx`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/bar-chart.test.tsx`, `src/components/chart/line-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `src/components/chart/chart-tooltip.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.5 - Generated summary and no data

Unless the caller gives a `summary`, a bar or line chart shall be summarised by the provider's `chartSummary` string from the number of drawn series and values and the lowest and highest drawn values (`2 series, 12 values, from 3 to 48`), and a donut by `donutSummary` from its total and its largest drawn segment with its share. A chart with no drawn value passes `isEmpty` to its `Chart` frame, which publishes `data-empty` on its root over any caller attribute of that name, draws no plot, and shows the provider's `noData` string in a `ui-chart__empty` slot, which is also its summary where the chart writes one from its values. Every chart of the family does so, the event chart and the linked line chart included.

Implementation: `src/components/chart/chart.tsx`, `src/components/chart/chart-summary.ts`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`, `src/core/strings/dashboard.ts`
Verification: `src/components/chart/bar-chart.test.tsx`, `src/components/chart/line-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `src/components/chart/event-chart.test.tsx`, `src/components/chart/linked-line-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.6 - Size

A bar or line chart shall draw `height` pixels tall (240 by default) and as wide as its root's measured content width (480 pixels before it is measured). The plotted area leaves room for the axis labels: on the left as wide as the widest left-axis label (measured in the root's font, or estimated at 7 pixels a character) plus 12 pixels, 24 pixels at the bottom, 8 at the top, and 16 (bar) or 24 (line) on the right. A donut draws a `diameter` pixel square (160 by default).

A drawing that follows the measured width asks for none of its own (`contain: inline-size` on `ui-chart__body`), so a chart in a flex item or a `1fr` track that grew narrows again with it. The place a host gives such a chart must have a width: one that shrinks to its content is as wide as the chart's title.

Implementation: `src/components/chart/use-chart-box.ts`, `src/components/chart/chart-layout.ts`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/bar-chart.test.tsx`, `src/components/chart/donut-chart.test.tsx`, `e2e/chart.spec.ts`, `e2e/contained-width.spec.ts`

### UIC-CHART-4.7 - Value formatters and custom tooltips

`BarChart`, `LineChart`, `ScatterChart`, `DonutChart` and `CalendarHeatmap` shall write each drawn value with `formatValue` when given, called with the value's datum: its series' `seriesId`, `seriesLabel` and position (`series`), where it sits (`at`: a bar's category, a line point's `x` as given, a scatter observation's `x`, a donut segment's `id`, a heatmap day's date) and its finite `value` (a scatter observation's `y`; a donut segment's datum names the segment as its series, and a heatmap's names its one unnamed series, `series` and `seriesId` 0 with an empty `seriesLabel`); the text names the value, shows in its tooltip and fills its table cell, so per-series units and precision stay together. A missing or unreadable value never reaches it. Without `formatValue`, and where `formatOptions` say nothing of digits, a number is written in the locale's format with as many decimals as a small value needs for three figures (`0.0002` or `0.0000000000000000000000001`, never `0`) and as the chart's values need to differ (`1.0001` beside `1.0002`), past a hundred decimals as the same figures times a power of ten (`1.23E-150`), in names, tooltips, the table, the summary, a numeric x and a [Sparkline](#uic-chart-12---sparkline)'s summary alike; a value rounded to nothing is `0`, never `-0`. `formatAxisValue` writes the value axis's tick labels instead, such as compact numbers, without changing those values' text. `ScatterChart`'s `formatAxisValue(value, axis)` writes both axes' tick labels, `x` or `y`, and an observation's x in its name, tooltip and table cell, as a line chart writes a point's x with its x axis; a donut and a heatmap have no value axis and take no `formatAxisValue`. A donut's total, its summary and a heatmap's legend and summary keep `formatOptions`. `renderTooltip` replaces the tooltip's content for the hovered or focused value, called with the same datum, the value's text (`value`) and its place's text (`at`) whether the pointer or the keyboard made it active; content of `null` or `undefined` keeps the default title, swatch, label and value. A heatmap day without a value keeps the default content. The tooltip stays a plain, non-interactive tooltip that closes as [UIC-CHART-4.4](#uic-chart-44---tooltip) says, and assistive technology reads the value's name, not the custom content. Formatters run at each render, so a change of locale, time zone or callback updates the text.

Implementation: `src/components/chart/value-format.ts`, `src/components/chart/use-value-format.ts`, `src/components/chart/chart-format.ts`, `src/components/chart/chart-points.tsx`, `src/components/chart/bar-chart.tsx`, `src/components/chart/bar-chart-model.ts`, `src/components/chart/line-chart.tsx`, `src/components/chart/line-chart-model.ts`, `src/components/chart/line-table.ts`, `src/components/chart/scatter-chart.tsx`, `src/components/chart/scatter-chart-model.ts`, `src/components/chart/scatter-geometry.ts`, `src/components/chart/donut-chart.tsx`, `src/components/chart/donut-table.ts`, `src/components/chart/calendar-heatmap.tsx`, `src/components/chart/calendar-heatmap-model.ts`
Verification: `src/components/chart/value-format.test.ts`, `src/components/chart/chart-format.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-4.8 - Choosing a value

With `onValueAction`, `BarChart`, `LineChart` and `DonutChart` shall make each drawn value a button (`role="button"`, keeping its name) and call `onValueAction` with the value's datum (UIC-CHART-4.7) when the reader clicks it, or presses Enter or Space alone while it is focused; a held key counts once, and the key goes no further. A click opens the value's tooltip as before. A click beside the values, on the legend, the view toggle or the table reports nothing. Without `onValueAction` the values stay images and Enter and Space do nothing.

Implementation: `src/components/chart/chart-points.tsx`, `src/components/chart/chart-format.ts`, `src/components/chart/bar-chart.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/line-chart-model.ts`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/chart-value-action.test.tsx`, `e2e/chart.spec.ts`

## UIC-CHART-5 - Bar chart

### UIC-CHART-5.1 - Bars

`BarChart` shall draw one `ui-bar-chart__bar` rectangle per finite value of each shown series (`series`, each with one value per entry of `categories`), in bands laid out by the band scale, one per category. `layout` publishes `data-layout`: `grouped` (the default) splits each category's band between the shown series, side by side, with a tenth of the band between bars; `stacked` piles a category's values into one bar, positive values upward from zero and negative values downward, in series order. Values that are not finite numbers draw no bar. Finite values whose stack would pass the largest number still keep their proportions and finite coordinates: the chart sums them divided by a power of two, and labels the value axis in scientific notation (or `formatOptions`), leaving out a tick past the largest number, so every tick is a finite value and no two ticks repeat.

Implementation: `src/components/chart/bar-chart.tsx`, `src/components/chart/bar-geometry.ts`, `src/utils/band-scale.ts`
Verification: `src/components/chart/bar-geometry.test.ts`, `src/components/chart/bar-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-5.2 - Orientation and axes

`orientation` shall publish `data-orientation`: `vertical` (the default) draws bars rising from a bottom category axis against a left value axis; `horizontal` draws bars growing from a left category axis against a bottom value axis. The value axis runs over a nice domain that always includes zero, about one tick every 40 pixels (vertical) or 80 pixels (horizontal), labelled for the locale with `formatOptions`, with grid lines across the plot. `minValue` and `maxValue` fix its ends, as on the line chart ([UIC-CHART-6.3](#uic-chart-63---value-axis)), so charts side by side can share a scale; with only one of them the other end is still nice, and a bar reaching past a fixed end, or starting below a fixed low end above zero, is cut at the plot's edge.

Implementation: `src/components/chart/bar-chart.tsx`, `src/components/chart/bar-geometry.ts`
Verification: `src/components/chart/bar-geometry.test.ts`, `src/components/chart/bar-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-5.3 - Table

The bar chart's table shall have a column of categories, headed by `categoryLabel` (the provider's `chartCategory` string by default), then one column per series, hidden ones included, with each formatted value, or nothing for a value that is not a finite number.

Implementation: `src/components/chart/bar-chart.tsx`
Verification: `src/components/chart/bar-chart.test.tsx`

## UIC-CHART-6 - Line chart

### UIC-CHART-6.1 - X axis

`LineChart` shall place each point of its series (`points` of `{ x, y }`) along x by `x`: ISO 8601 dates or date-times make a time axis read in `timeZone` (the provider's by default, else the browser's once hydrated and UTC before) with calendar ticks from the time scale (hour, minute and second ticks for date-times spanning less than a few days, [UIC-SCALES-2.4](SCALES.md#uic-scales-24---choosing-a-unit)), and numbers a linear axis; the first point decides which, and points whose `x` cannot be read are left out. The axis spans the lowest to the highest `x`, about one tick every 80 pixels. In names, the tooltip and the table, dates read as medium dates (with the time for a date-time, to the second where two values share a minute and to the millisecond where two share a second; a time that occurs twice as the clocks go back names its zone, `1:15 AM EDT` and `1:15 AM EST`) and numbers in the locale. Axis ticks and those dates write their spaces as plain spaces ([UIC-INTL-FORMAT-1.3](INTL-FORMAT.md)), so a server-rendered axis hydrates unchanged.

The x axis shall read ISO dates and date-times as the time scale does, so its ticks and the points agree. Each distinct x text is read once per series and time zone, and every later use (the value range, the x range, the placing, the labels, the table) looks the instant up: a new box size or a legend toggle reads no date again. Measured in jsdom, one series of 20 000 plain dates in `America/New_York` lays out again at a new width in about 14 ms instead of about 1 600 ms, and 20 000 date-times ending in `Z` lay out first in about 60 ms instead of about 480 ms.

Implementation: `src/components/chart/line-chart.tsx`, `src/components/chart/line-chart-model.ts`, `src/components/chart/line-x-axis.ts`, `src/utils/time-scale.ts`, `src/utils/read-time-instant.ts`
Verification: `src/components/chart/line-geometry.test.ts`, `src/components/chart/line-chart.test.tsx`, `src/utils/read-time-instant.test.ts`, `e2e/chart.spec.ts`

### UIC-CHART-6.2 - Lines, areas and points

Each shown series shall draw a `ui-line-chart__line` path (with no fill) through its points in x order and a `ui-line-chart__point` circle on each finite value. A missing value ([UIC-CHART-6.5](#uic-chart-65---missing-values)) breaks the line, which resumes at the next one. `variant` publishes `data-variant`: `line` (the default) or `area`, which also fills a `ui-line-chart__area` under each line, toward zero or the edge nearest it.

Implementation: `src/components/chart/line-chart.tsx`, `src/components/chart/line-geometry.ts`
Verification: `src/components/chart/line-geometry.test.ts`, `src/components/chart/line-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-6.3 - Value axis

The value axis shall run from `minValue` to `maxValue` when given, keeping values beyond them at the edges; with only one of them, the other end still extends to a whole tick step, and a bound past the data never reverses the axis, which always runs from its lower to its higher end. Otherwise it runs over a nice domain that includes zero and every drawn value (a value whose x the axis cannot read is not drawn and does not stretch the axis; a value that is not a finite number at a readable x still breaks the line), about one tick every 40 pixels, with grid lines across the plot.

The domain comes from the finite values alone, however many there are (a series of 200 000 values draws).

Implementation: `src/utils/summarize-numbers.ts`, `src/components/chart/line-geometry.ts`
Verification: `src/components/chart/line-geometry.test.ts`

### UIC-CHART-6.4 - Table

The line chart's table shall have one row per distinct x value of any series, in x order, headed by its formatted x value under `categoryLabel` (the provider's `chartCategory` string by default), then each series' formatted value at that x, or nothing. The table reads coordinates from every series, hidden ones included, so it keeps its rows (numbers or dates) whichever series are drawn, also with every series hidden.

A repeated coordinate shall use its first point in each series, leaving the cell blank if that point has no finite value.

Implementation: `src/components/chart/line-table.ts`, `src/components/chart/line-chart.tsx`
Verification: `src/components/chart/line-table.test.ts`, `src/components/chart/line-chart.test.tsx`

### UIC-CHART-6.5 - Missing values

A point's `y` may be `null`, a missing value, as JSON writes one; a `y` that is not a finite number is missing too. A missing value shall draw no point and break the line and the area there (a run of missing values makes one break), unless `connectsMissing` draws them straight across it; either way it is never read as zero: it does not stretch the value axis, count in the generated summary, take keyboard focus (the arrow keys move from the value before it to the value after it, which keep their identities) or show a tooltip. Its x still counts toward the x axis and the table, whose cell for it is blank. A series of only missing values draws nothing, and a chart with no other values shows its no-data state. No missing value produces SVG coordinates that are not numbers.

Implementation: `src/components/chart/line-geometry.ts`, `src/components/chart/line-table.ts`, `src/components/chart/line-chart.tsx`
Verification: `src/components/chart/line-geometry.test.ts`, `src/components/chart/line-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-6.6 - Downsampling

With `downsample`, each series shall draw, of each run of values between breaks, only the first, lowest, highest and last value in each pixel column of the plot, in x order: values sharing an x share a column, and the line keeps every column's extremes, each run's ends and every break. Kept values are real points, never averaged or moved, so each is a named, focusable point with its own tooltip, and the arrow keys step through them; the summary counts every drawn value and the table lists every value. The value a reader focused last and the one whose tooltip shows stay drawn while they are in the data, whichever values their column keeps, so focus and the tooltip hold while samples arrive or the chart changes width ([UIC-CHART-4.3](#uic-chart-43---keyboard)). Downsampling is deterministic, recomputes when the series or the box size changes and never changes the caller's arrays. Without `downsample`, a run with more points than twice the plot's width in pixels is downsampled by itself and a shorter run draws every value; `downsample={false}` draws every value of every run. Measured in jsdom on a 480-pixel chart, 100 000 values draw about 1 600 points instead of 100 000, in about a sixteenth of the time and an eighth of the memory. Only kept values are named and numbered, values already in x order skip the sort, and the value range is found in one pass: in a production build two series of 20 000 values mount in about 110 ms instead of about 700 ms, and of 200 000 in about 270 ms.

Implementation: `src/components/chart/line-sampling.ts`, `src/components/chart/line-pins.ts`, `src/components/chart/line-geometry.ts`, `src/components/chart/line-chart.tsx`
Verification: `src/components/chart/line-sampling.test.tsx`, `src/components/chart/line-pins.test.ts`, `e2e/chart.spec.ts`

### UIC-CHART-6.7 - Resting points

`points` shall publish `data-points` on the chart: `all` (the default) draws every point at rest, and `active` asks a stylesheet to hide the resting points of a series too dense to read them. Each `ui-line-chart__point` that is the only value of its run, with no neighbour to draw a line to, publishes `data-alone`, so it stays visible; the hovered or focused point keeps `data-active` and focus as before. `points` changes no name, focus order, tooltip, table or summary: every value stays a focusable point. The reference stylesheet hides a resting point under `data-points="active"` unless it is active, alone or focus-visible.

Implementation: `src/components/chart/line-chart.tsx`, `src/components/chart/line-geometry.ts`, `labs/reference/chart.css`
Verification: `src/components/chart/line-chart.test.tsx`, `e2e/chart.spec.ts`

## UIC-CHART-7 - Donut chart

### UIC-CHART-7.1 - Slices and total

`DonutChart` shall draw one `ui-donut-chart__slice` ring segment per shown segment with a finite, positive `value`, clockwise from the top, each spanning its share of the shown total (a share so near the whole ring that its ends meet is drawn as the whole ring is, in two halves), around a hole of 60% of the radius, and the total in the middle through the provider's `totalCount` string in a `ui-donut-chart__total` text hidden from assistive technology. Finite amounts whose sum exceeds the numeric range shall retain their proportions; an unrepresentable total remains infinity.

Implementation: `src/components/chart/donut-chart.tsx`, `src/components/chart/donut-geometry.ts`, `src/utils/resolve-amount-shares.ts`
Verification: `src/components/chart/donut-geometry.test.ts`, `src/components/chart/donut-chart.test.tsx`, `src/utils/resolve-amount-shares.test.ts`, `e2e/chart.spec.ts`

### UIC-CHART-7.2 - Table

The donut chart's table shall list every segment, hidden ones included, with its formatted value and its share of the whole, under the headings `categoryLabel` (the provider's `chartCategory` string by default), `chartAmount` and `chartShare`. It shall use the same finite, positive amounts as the drawing, treating other amounts as zero.

Implementation: `src/components/chart/donut-chart.tsx`, `src/components/chart/donut-table.ts`, `src/components/chart/donut-geometry.ts`
Verification: `src/components/chart/donut-chart.test.tsx`, `src/components/chart/donut-table.test.ts`

## UIC-CHART-8 - Accessibility

### UIC-CHART-8.1 - Named figure

The root shall be a figure (`role="figure"`) named by its visible `label`, or by `aria-label` or `aria-labelledby`, which take precedence, and described by its summary.

Implementation: `src/components/chart/chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-8.2 - Decorative marks

Axes, lines, areas and the donut's total shall add nothing assistive technology reads beyond the named values, the summary and the table: axes and the total are hidden from it, and lines and areas carry no role.

Implementation: `src/components/chart/chart-axis.tsx`, `src/components/chart/line-chart.tsx`, `src/components/chart/donut-chart.tsx`
Verification: `src/components/chart/chart.test.tsx`, `src/components/chart/line-chart.test.tsx`

## UIC-CHART-9 - Reference lines and bands

### UIC-CHART-9.1 - Placement

`BarChart` and `LineChart` shall draw `references` along their value axis, and `LineChart` also `xReferences` along its x axis, read as the axis reads its points (dates in `timeZone`, or numbers). A reference is a line at a `value` (`type` `line`, the default) or a band between `from` and `to` (`type: 'band'`), with an `id` that keys it among the references of its axis (a value reference and an x reference may share one), a `label` drawn beside it and an optional `tone`. Each draws, in a `ui-chart__references` group under the values, a `ui-chart__reference` group (`data-kind` `line` or `band`, `data-axis` `y` for a value axis running up the plot, `x` for one running across it, as a horizontal bar chart's does, and `data-tone`) holding a `ui-chart__reference-line` or `ui-chart__reference-band` across the whole plot. Its label is drawn over the values, so no bar hides it, in a `ui-chart__reference-labels` group: a `ui-chart__reference-label` with the same data attributes, at the inline end of a horizontal reference and the top of a vertical one, mirrored in right-to-left reading. References follow the axis as it changes, with the box size, the shown series and `minValue` and `maxValue`, but never stretch an automatic domain: a line beyond the axis draws nothing, a band is cut to the plot and draws nothing when none of it is inside, and a value that cannot be read on its axis (not a finite number, or a date on a number axis) draws nothing, so no reference produces invalid SVG coordinates. Labels that overlap draw over one another in the given order.

Implementation: `src/components/chart/chart-references.tsx`, `src/components/chart/bar-chart.tsx`, `src/components/chart/bar-chart-model.ts`, `src/components/chart/line-chart.tsx`, `src/components/chart/line-chart-model.ts`
Verification: `src/components/chart/chart-references.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-9.2 - Accessibility

References shall be decorative in the drawing: their group is hidden from assistive technology and lets the pointer through (`pointer-events="none"`), so they never take focus, a tooltip or a press from the values. The generated summary lists them after the values with the provider's `chartSummaryReferences` string, each read with `chartReferenceLine` (label and value) or `chartReferenceBand` (label and range) in the chart's number or date format, joined as a list in the locale; a reference whose values cannot be read is left out. A caller's `summary` replaces it all.

Implementation: `src/components/chart/chart-references.tsx`, `src/components/chart/chart-summary.ts`, `src/core/strings/dashboard.ts`
Verification: `src/components/chart/chart-references.test.tsx`

## UIC-CHART-10 - Scatter chart

### UIC-CHART-10.1 - Observations

`ScatterChart` shall draw each shown series' observations as `ui-scatter-chart__point` circles on two linear axes, `x` across and `y` up, each axis spanning `xRange` and `yRange` when given (`[low, high]`, either end `undefined` to follow the data, as the linked chart's `yRange` and `visibleRange` are intervals), else a nice extent of the drawn values (one value widens to a tenth of it either side, or 1 for zero); with one bound of an axis given, its other end still extends to a whole tick step, and the axis always runs from its lower to its higher end. Values beyond a fixed bound sit at its edge. An observation whose `x` or `y` is `null` or not a finite number draws nothing, takes no focus and never stretches an axis; a chart with no drawn observation shows its no-data state. Each observation is keyed by its series' `id` and its own `id`, so observations at the same coordinates stay distinct and keep their identity when others move or the data reorders; a repeated `id` within a series keeps its first observation.

Implementation: `src/components/chart/scatter-geometry.ts`, `src/components/chart/scatter-chart.tsx`
Verification: `src/components/chart/scatter-geometry.test.ts`, `src/components/chart/scatter-chart.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-10.2 - Names, keyboard, tooltip and table

Each observation shall be a point named, through the provider's `chartValue` (with its `label`) or `chartPointValue` strings, by its series, its label and its coordinates written with `chartCoordinates` and the axis names `xLabel` and `yLabel` (`chartXAxis` and `chartYAxis` by default). The arrow keys move within a series in x order, then y order, then given order, and between series to the nearest x, as for other charts ([UIC-CHART-4.3](#uic-chart-43---keyboard)); the tooltip shows the label, the series and the coordinates. The legend shows and hides series; the summary describes the shown y values; the table lists every observation, hidden series included, under `chartPoint`, `chartSeries` and the axis names, with blank cells for missing values.

Implementation: `src/components/chart/scatter-chart.tsx`, `src/components/chart/scatter-chart-model.ts`, `src/core/strings/dashboard.ts`
Verification: `src/components/chart/scatter-chart.test.tsx`, `e2e/chart.spec.ts`

## UIC-CHART-11 - Calendar heatmap

### UIC-CHART-11.1 - Days

`CalendarHeatmap` shall draw every day from `start` to `end` (by default the first and last readable given days, at most twenty years apart) as a `ui-calendar-heatmap__cell` square, a week per column from `firstDayOfWeek` (the locale's by default) and a weekday per row. Dates are `YYYY-MM-DD` calendar days, including years before 0100, never instants, so no time zone moves a day: leap days and week and year boundaries fall in their own week and weekday. Each day publishes `data-state`: `value` for a finite number (zero included), `missing` for a day given with `null` or a value that is not a finite number, and `absent` for a day not given; a repeated date keeps its first entry and an unreadable one is left out. A bound the host leaves out never stretches the drawing over more than twenty years, so one placeholder date (`0001-01-01`, `9999-12-31`) cannot fill the page with squares: without bounds the drawing takes the twenty years that hold the most given days, the latest on a tie, and with one bound the furthest given day within twenty years of it. Days outside are left out of the drawing and its table; `start` and `end` together draw any span. Short month names label each month's first column (`ui-calendar-heatmap__month`) and short weekday names every other row (`ui-calendar-heatmap__weekday`), in the locale, hidden from assistive technology. Months and days are named in the locale's language and in the locale's own calendar, or in the Gregorian calendar where that calendar has other months ([UIC-PERIOD-FIELD-1.1](PERIOD-FIELD.md#uic-period-field-11---value)), so `fa-IR` names the month that starts on 1 March as March, not Esfand. Squares are `cellSize` wide (14 pixels by default) and shrink to fit the frame's width down to 8, past which the drawing is wider than the frame. Right-to-left reading mirrors the columns. A range that is empty, reversed or holds no value shows the no-data state.

Implementation: `src/components/chart/heatmap-geometry.ts`, `src/components/chart/calendar-heatmap.tsx`, `src/utils/find-densest-span.ts`
Verification: `src/components/chart/heatmap-geometry.test.ts`, `src/components/chart/calendar-heatmap.test.tsx`, `e2e/chart.spec.ts`, `src/utils/find-densest-span.test.ts`

### UIC-CHART-11.2 - Levels and legend

A value shall publish its intensity as `data-level`, from 0 to `levels` (4 by default and for a nonfinite count): 0 holds values at or below `minValue` (zero, or the lowest value below zero, by default), and each further level an equal step up to `maxValue` (the highest value by default). Finite readings across the full numeric range retain their proportional levels and finite legend boundaries. A value beyond a bound draws at the nearest level and publishes `data-outlier` (`low` or `high`). The meaning never rests on color alone: every day's name and tooltip give its value, and a `ui-calendar-heatmap__legend` list, named by the provider's `heatmapLegend` string, names each level by the values it spans (`heatmapAtMost`, `heatmapRange`, `heatmapAtLeast`; only level 0 when every value sits at the lower bound, as for a quiet period of zeros, so no `0 to 0` level is listed), then missing (`heatmapMissing`) and absent (`noData`) days when any draw, each item a `ui-calendar-heatmap__legend-item` holding a decorative `ui-calendar-heatmap__legend-swatch` (with the same `data-level` or `data-state`) and a `ui-calendar-heatmap__legend-label`. `showLegend={false}` hides it.

Implementation: `src/components/chart/heatmap-geometry.ts`, `src/components/chart/calendar-heatmap-model.ts`, `src/components/chart/calendar-heatmap.tsx`
Verification: `src/components/chart/heatmap-geometry.test.ts`, `src/components/chart/calendar-heatmap.test.tsx`

### UIC-CHART-11.3 - Names, keyboard, tooltip and table

Each day shall be a point named, through the provider's `chartPointValue` string, by its date in the locale and its value (or `heatmapMissing` or `noData`). The days are one tab stop: the up and down arrows move a day within the week, the left and right arrows a week (as they look in right-to-left reading), and Home and End to the first and last of that weekday; the hovered or focused day's tooltip shows its date and value. The generated summary (`heatmapSummary`) counts the days and values and gives the lowest and highest; the table lists every given day in the range in date order under `chartDate` and `chartAmount`, a missing value as `heatmapMissing`. New `days` replace the drawing, the legend and the table.

Implementation: `src/components/chart/calendar-heatmap.tsx`, `src/components/chart/calendar-heatmap-model.ts`, `src/core/strings/dashboard.ts`
Verification: `src/components/chart/calendar-heatmap.test.tsx`, `e2e/chart.spec.ts`

## Sparkline

`Sparkline` draws a series of numbers as a word-sized line or area with no axes, such as a week of daily counts beside a figure or in a table cell. It lays the series out with the linear scale ([SCALES.md](SCALES.md)) and is an image named by its label and described by its lowest, highest and last values.

## UIC-CHART-12 - Sparkline

### UIC-CHART-12.1 - Parts

`Sparkline` shall render a `ui-sparkline` `<svg>` of `width` by `height` pixels (80 by 24 by default) with a matching `viewBox`, holding a `ui-sparkline__line` path (with no fill) through each run of two or more consecutive finite values and, for `variant="area"`, a `ui-sparkline__area` path under it. A finite value with no finite neighbour, such as the only value of a series, is drawn as a `ui-sparkline__dot` circle instead, so every finite value stays visible without markers. `variant` publishes `data-variant`: `line` (the default) or `area`.

Implementation: `src/components/chart/sparkline.tsx`
Verification: `src/components/chart/sparkline.test.tsx`, `e2e/chart-sparkline.spec.ts`

### UIC-CHART-12.2 - Layout

The values shall be spaced evenly from the left edge to the right in their order, and placed from the bottom edge (`minValue`, by default the lowest value) to the top (`maxValue`, by default the highest), inside a 3 pixel inset that keeps edge markers whole; values beyond `minValue` or `maxValue` stay at the edge. Equal values sit on the middle line, and a single value at the centre. The area fills from the line toward zero: to zero when zero lies between the bottom and the top, and otherwise to the edge nearest zero (the bottom for positive values), also when every value is equal or `minValue` equals `maxValue`. Coordinates are rounded to two decimals.

Calculating the finite value range shall not depend on the runtime limit on function arguments.

Implementation: `src/utils/summarize-numbers.ts`, `src/components/chart/sparkline-geometry.ts`, `src/utils/linear-scale.ts`
Verification: `src/utils/summarize-numbers.test.ts`, `src/components/chart/sparkline-geometry.test.ts`, `src/components/chart/sparkline.test.tsx`, `e2e/chart-sparkline.spec.ts`

### UIC-CHART-12.3 - Gaps

A value that is not a finite number shall leave a gap: the line and the area break there and resume at the next finite value, which keeps its place in the series. Nothing joins values across a gap; a finite value between two gaps (or a gap and an end) is a `ui-sparkline__dot`. A series with no finite value draws no line, area or dot and publishes `data-empty`.

Implementation: `src/components/chart/sparkline-geometry.ts`, `src/components/chart/sparkline.tsx`
Verification: `src/components/chart/sparkline-geometry.test.ts`, `src/components/chart/sparkline.test.tsx`, `e2e/chart-sparkline.spec.ts`

### UIC-CHART-12.4 - Markers

`markers` shall draw a `ui-sparkline__marker` circle with `data-marker` for each listed point: `min` at the first lowest value, `max` at the first highest and `last` at the last finite value. A series with no finite value draws no markers.

Implementation: `src/components/chart/sparkline.tsx`, `src/components/chart/sparkline-geometry.ts`
Verification: `src/components/chart/sparkline.test.tsx`, `src/components/chart/sparkline-geometry.test.ts`, `e2e/chart-sparkline.spec.ts`

### UIC-CHART-12.5 - Hooks and caller attributes

`Sparkline` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref` and caller `data-*` attributes to its `<svg>`; caller attributes never replace a hook attribute.

Implementation: `src/components/chart/sparkline.tsx`
Verification: `src/components/chart/sparkline.test.tsx`

## UIC-CHART-13 - Accessibility

### UIC-CHART-13.1 - Named image

The `<svg>` shall have `role="img"`, be named by `aria-label` or `aria-labelledby`, and take no tab stop.

Implementation: `src/components/chart/sparkline.tsx`
Verification: `src/components/chart/sparkline.test.tsx`, `e2e/chart-sparkline.spec.ts`

### UIC-CHART-13.2 - Summary

The image shall be described by a `<desc>` that reads its lowest, highest and last values through the provider's `seriesSummary` string (`Low 4, high 18, last 15`), formatted for the locale with `formatOptions`, or the `noData` string for a series with no finite value. A caller's `aria-describedby` is kept after it.

Implementation: `src/components/chart/sparkline.tsx`, `src/core/strings/content.ts`
Verification: `src/components/chart/sparkline.test.tsx`, `e2e/chart-sparkline.spec.ts`

## UIC-CHART-14 - Numeric viewport

### UIC-CHART-14.1 - Shared pan, zoom and numeric scales

`LinkedLineChart` and `EventChart` accept `ChartViewportProps`. A positive, increasing `visibleRange` on a logarithmic axis, or any finite increasing range on a linear axis, controls the view in original x units. `defaultVisibleRange` initializes an uncontrolled view. The view intersects the data extent and falls back to the capture extent when the intersection is empty. `onVisibleRangeChange` reports requested changes. The initial extent includes the capture, and reset restores that extent. `xScale` defaults to `linear`. With `log`, equal ratios occupy equal distances and only positive x values draw; values a very narrow view tells apart keep places of their own. `xLabel` names the axis and `formatX` formats its ticks.

Drag a zoomed plot to pan, Shift+drag to preview and zoom to a horizontal interval, or Ctrl+wheel (Cmd+wheel on macOS: the wheel with Control or Meta, as a trackpad pinch also reports) to zoom around the pointer, by 0.8 per step in and 1.25 out. A step is one mouse wheel notch, or 50 pixels of wheel travel added up across events, so a trackpad pinch's small deltas zoom gradually; a line or page wheel steps once per event. Every zoom wheel over the plot is kept from zooming the page. A zoom during a drag is kept: the drag goes on from the zoomed view. Escape during a drag ends it and reaches nothing else, such as a dialog around the chart: an interval being selected zooms nothing, and a pan, a mark or an axis stays where it has gone. Ordinary wheel input scrolls the page. Choose **Reset view** in the plot context menu to restore the full extent. The pointer is read in the drawing's own pixels, so all of this acts at the x under it inside a page that is zoomed or scaled.

The viewport’s `data-gesture` identifies the interaction as `idle`, `pan`, `panning`, `select`, `selecting`, `zoom-in`, `zoom-out`, `move-mark`, `move-y` or `move-axis`. The reference styles show a grab hand when panning is available, a closed hand during a pan, a magnifier for zoom, a crosshair during interval selection and a horizontal resize cursor on movable marks and a vertical one while a y axis moves.

On the focused viewport, Left/Right pan one fifth of the visible span, +/− zoom at the center and Home resets. All moves operate in the displayed scale and remain within the capture extent. Secondary click, long touch, Shift+F10 and the Context Menu key open the existing ContextMenu.

Implementation: `src/components/chart/numeric-axis.ts`, `src/components/chart/chart-viewport.tsx`, `src/components/chart/use-plot-pointer.ts`, `labs/reference/chart.css`
Verification: `src/components/chart/numeric-axis.test.ts`, `src/components/chart/use-plot-pointer.test.tsx`, `src/components/chart/use-y-zoom.test.tsx`, `src/components/chart/event-chart.test.tsx`, `e2e/chart-measurements.spec.ts`, `src/utils/pointer-drag-escape.test.tsx`

## UIC-CHART-15 - Linked line chart

### UIC-CHART-15.1 - Aligned channels and dense captures

`LinkedLineChart` accepts keyed `channels` with a label and `samples` of numeric x and numeric or null y. Each channel accepts `unit`, `formatY`, `yRange`, `yScale`, a separately sampled dashed `reference` trace, a numeric `threshold` and a numeric `baseline`, a horizontal resting level drawn as `ui-linked-line-chart__baseline`. Samples may carry `lower` and `upper` error limits. A valid pair shades a band at that coordinate. A channel's `band` is an acceptance band of `LinkedChartBandSample` values (`x`, `lower`, `upper`) sampled on its own x grid, which a host can move with a cursor without touching the samples. A valid band draws even when the capture has no measured or reference samples yet. It draws in the envelope layer with the sample limits, joins the y extent, and counts for “first sample outside the band”, interpolated linearly between its neighbors with inclusive limits. Channels share an x scale and margin, with independent linear or positive logarithmic y scales and a common `channelHeight` in pixels. Every channel displays the same horizontal axis ticks, formatted values, and visible `xLabel`. Panning, zooming, resizing and controlled range changes update the aligned axes together. Named `xReferences` stay fixed across channels. Axis limits and reference styling use the existing chart conventions.

Within each uninterrupted run the line retains first, lowest, highest and last samples per pixel column, in source x order. A missing measurement breaks the line. Missing or reversed bounds break the band. Zooming and resizing recompute the drawing from source values with a neighbor across each viewport edge, and cut the line, the comparison trace and the bands a little outside the plot, so however deep the zoom no path runs far past it. A channel object is read once: while a host streams samples into one channel by passing a new object for it, the channels it passes unchanged are neither read nor, in an unchanged view, drawn again. A list that grew in place is read again, and so is a fixed window that rolled in place (its first or last sample is another one). The table exposes full-resolution measurements, reference samples and band bounds. Each component also accepts the Chart frame's name, summary, table-view controls and root props.

Implementation: `src/components/chart/linked-line-chart.tsx`, `src/components/chart/linked-channel.ts`, `src/components/chart/ordered-channel.ts`, `src/components/chart/plot-clip.ts`, `src/components/chart/linked-model.ts`, `src/components/chart/linked-lane.tsx`, `src/components/chart/linked-surface.tsx`, `labs/src/chart-measurement-cases.tsx`, `labs/src/chart-missing-cases.tsx`
Verification: `src/components/chart/linked-channel.test.ts`, `src/components/chart/linked-line-chart.test.tsx`, `e2e/chart-measurements.spec.ts`, `src/components/chart/plot-clip.test.ts`, `src/components/chart/cursor-sampling.test.ts`

### UIC-CHART-15.2 - Cursor coordinates and readout

The cursors with ids `A` and `B` are the measuring pair (UIC-CHART-15.3 gives the collection). Readings, positions and differences are written with the channel's `formatY` and with `formatX`; without them, in the locale's number format with at most twelve significant digits, so a difference shows no rounding noise, as the y axes and a logarithmic x axis are. A cursor dot marks the reading at the shared x coordinate. Dragging a cursor, moving it by keyboard, and placing or inserting it manually from the plot menu snap to the nearest acquired sample on that channel within 8 plot pixels. A table edit checks the grids of all linked channels. Between snap regions the cursor moves freely. Host-supplied positions, calculated crossings and movable markers keep their coordinates through pan, zoom and resize. Its slider expresses position as a percentage and announces the coordinate and reading in host units. Each cursor is a named slider with an editable position in the readout table. Drag or use arrow keys to move a cursor, Shift+arrow for a larger move, and Home/End for the visible edges. Cursors can cross. The readout of the pair, its absolute x separation and each channel's readings and signed B minus A amplitude, reaches a host through `measurements` (its context's `pair`) or `sampleLinkedChannel`. At an acquired coordinate, the reading retains the original sample even when drawing reduction omitted it. Between consecutive valid samples the reading interpolates along the plotted segment in the current axis scales and carries `interpolated: true`. Outside the visible range, outside a channel’s samples or across a missing value the reading is null. Proximity is measured along the displayed axis. A tie between two distinct coordinates picks the earlier sample. Peak-to-peak is the maximum minus minimum of the channel's full-resolution measurements in the visible x range.

The plot menu inserts a cursor at the pointer or focused coordinate. New cursors take the first alphabetic id (A through Z, then AA, AB and so on) that no cursor uses as its id or label. Existing ids stay stable. The menu on a movable cursor or anywhere on its readout row offers Delete cursor. Focus the row name and press Shift+F10 for keyboard access. Fixed references and channel points keep their host coordinates. B minus A measurements and zoom between cursors require both A and B. Peak-to-peak placement restores both.

`ChartCursorProps` is one collection: controlled `cursors`, initial `defaultCursors`, and `onCursorsChange(cursors)` for all insertions, moves, renames and deletions. Without either the chart starts with `A` and `B` at the ends of the capture. Each `LinkedChartCursor` has a unique stable `id` (a `Key`, as every other mark has) and a finite source coordinate `value`, as markers and x references (`ChartReferenceLine`) have. Its optional `label` is the editable display name and defaults to the id as text. Renaming preserves identity, position and the roles of A and B in measurements. A cursor with `isPermanent`, such as a host's measurement origin, moves like any other but offers no rename editor or delete action, and the Delete key leaves it in place. When a mark is removed with the Delete key or from its menu while it has focus, focus moves to the next mark of the same plot along its axis, else the previous one, else the plot; Delete held down removes one mark only.

The cursor readings table has a row for each A/B cursor, named movable marker and fixed x reference, plus each host-supplied channel point. Each channel has its own column with its amplitude unit. The position column gives the shared coordinate once. Amplitudes evaluated between samples have an ≈ prefix. The footer gives signed B minus A differences and visible-range peak-to-peak amplitudes. Absolute x separation appears in the caption. Click or keyboard-activate a movable position to edit it as text. Enter or blur commits a valid position and Escape cancels. Numbers are read in the locale's notation, with its grouping, decimal sign and digits (a dot is also a decimal sign where the locale does not group with it), and bare ones use source units. The optional `xUnits` map supplies accepted case-sensitive suffixes and their multipliers in source units. Invalid, unknown-unit or out-of-extent entries keep the editor open with an error. Fixed coordinates remain labels. Click or keyboard-activate a cursor name to rename it across the plots, readout, difference row and menus. Names are trimmed, nonempty and unique among displayed cursor names. Time and name editors occupy the saved label’s space while editing, including when validation is shown.

The optional `measurements` prop accepts ready-made rows or a pure function of `LinkedChartMeasurementContext`. It receives all named cursors with their source positions and editable labels, movable markers, fixed x references, the visible range, original channels, the A/B readout (null when either is missing), and two lookups by channel id and coordinate. `sampleAt` returns the same acquired or interpolated reading as the cursor table. `nearestDisplayedSample` looks up the closest retained drawing point. Results follow pointer, keyboard, table edits and host prop updates. Each `LinkedChartMeasurementRow` has a stable `id`, `label`, optional scalar `value` and optional `valuesByChannel` map. Cells accept host-rendered content with its own units. The table appends rows in caller order and leaves missing values empty.

A channel accepts optional `points: readonly LinkedChartPoint[]`. Each point has a channel-local `id`, a `label`, and numeric `x` and `y` in source units. Points are fixed annotations. The plot draws a labeled point within its axes and the table retains its supplied coordinates when zoomed away. Each point annotates one channel. Its coordinates are independent of the acquired samples and measurements.

Clicking a fixed channel point or its label, or pressing Enter or Space on the focused point, highlights its readout row and scrolls it into view. The point exposes its pressed state and references the row through `aria-details`. The row exposes `aria-current`. Selection follows the chart, channel and point identity even when labels, keys or coordinates coincide across channels. Pressing or focusing a movable cursor or marker in any channel highlights its shared readout row. The highlight follows a cursor through dragging, keyboard movement, menu placement and row editing. Handling a movable mark preserves the plot scroll position. Readout columns size from the container and its headings, so changing digit counts, signs, decimal places or units during a drag keeps the column boundaries fixed. Extra channels can scroll within the readout.

Clicking any body or footer row selects it. A cursor, marker, fixed reference or channel point emphasizes its matching plotted element. The difference row highlights A and B, and peak-to-peak rings the minimum and maximum source samples for every channel in the current view. The row names of fixed positions and results are keyboard-activatable buttons. Movable positions keep their editing controls. Selection preserves the active viewport.

A host measurement can supply `highlights: readonly LinkedChartHighlight[]`. A `sample` takes `channelId`, `x` and `y`. An `interval` takes `from`, `to` and an optional `channelId`. A `channel` takes `channelId`. These use source coordinates and follow the current scales and viewport. When omitted, a result emphasizes its `valuesByChannel` traces, or all traces for a capture-wide scalar.

Implementation: `src/components/chart/cursor-sampling.ts`, `src/components/chart/linked-line-chart.tsx`, `src/components/chart/linked-model.ts`, `src/components/chart/chart-placement.tsx`, `src/components/chart/linked-points.tsx`, `src/components/chart/linked-readings.tsx`
Verification: `src/components/chart/cursor-sampling.test.ts`, `e2e/chart-cursor-sampling.spec.ts`, `src/components/chart/linked-line-chart.test.tsx`, `src/components/chart/linked-legend.test.tsx`, `src/components/chart/linked-channel.test.ts`, `e2e/chart-measurements.spec.ts`

### UIC-CHART-15.3 - Manual and automatic measurement placement

Each channel menu places A, B, a new marker or an existing marker at the pointer coordinate (keyboard uses the focused mark or viewport midpoint), the nearest displayed sample, the first full-resolution minimum or maximum, first rising or falling threshold crossing, or first sample strictly outside its supplied band. Crossings linearly interpolate consecutive valid source values in data units. Samples exactly on a band limit pass. Unavailable measurements disable their actions. Peak-to-peak places A at the minimum and B at the maximum together. Zoom between cursors fits their span. `markers`, `defaultMarkers` and `onMarkersChange` use the existing named reference-line shape. A position is edited as the text it shows where that text reads back as the position, and as the plain number in source units where it does not, such as when `formatX` writes another unit without naming it or groups thousands: a bare number typed there is always in source units. Move a marker by drag, keyboard, or numeric entry and remove it from its reading row’s context menu or with the Delete key. The dragged mark carries `data-dragging` until release or cancellation. The reference styles thicken the active line from 1 to 2 pixels during a drag or keyboard focus. The transparent hit area keeps its width. Placement only changes marker or cursor coordinates.

Implementation: `src/components/chart/chart-placement.tsx`, `src/components/chart/linked-channel.ts`, `src/components/chart/linked-line-chart.tsx`
Verification: `src/components/chart/linked-line-chart.test.tsx`, `src/components/chart/linked-channel.test.ts`, `e2e/chart-measurements.spec.ts`

### UIC-CHART-15.4 - Differential cursor pairs

`differentials`, `defaultDifferentials` and `onDifferentialsChange` control a keyed collection of `LinkedChartDifferential`. Each pair has an `id`, a `label`, two `LinkedChartEndpoint` values (`from`, `to`), and an `axis`. X pairs share the horizontal axis. Y pairs require a `channelId` and use that channel’s amplitude scale and unit. The readout shows both endpoints and their signed difference in source units, including on logarithmic scales.

An endpoint is a free numeric coordinate or a live binding. Bind a named point by `{type: 'point', channelId, id}`, an acquired sample by `{type: 'sample', channelId, x}`, an ordinary cursor by `{type: 'cursor', id}`, or a marker or fixed reference by its `type` and `id`. Y bindings to x-only sources evaluate the owning channel’s acquired or interpolated amplitude at the bound coordinate. Missing samples, targets and incompatible channels yield unavailable readings. Bindings resume when the source returns. Pan, zoom and drawing reduction preserve the underlying measurement. Host measurement functions receive `differentials`, a list of `LinkedChartDifferentialReading` with the cursor definition, resolved endpoints and signed delta. Unavailable numbers are `null`. The change callback reports definition edits.

The plot menu adds and removes pairs and binds each endpoint separately. The menu on a diamond offers its endpoint directly. Free position detaches at the current value. Dragging a diamond or using the arrow, Shift+arrow, Home or End keys sets that endpoint to a free coordinate. Delete or the reading row’s context menu removes the pair. X handles move horizontally and Y handles vertically. Selecting either handle highlights the pair’s row. Selecting the row highlights both endpoints and their shaded span. Each pair lightly fills the visible interval beneath the grid and traces, including when the endpoints cross or extend beyond the view. Coincident or unresolved endpoints have no area. The bands follow the live coordinates and pass pointer events through.

Implementation: `src/components/chart/chart-differentials.ts`, `src/components/chart/use-chart-differentials.ts`, `src/components/chart/differential-marks.tsx`, `src/components/chart/differential-menu.ts`
Verification: `src/components/chart/chart-differentials.test.tsx`, `e2e/chart-differentials.spec.ts`

### UIC-CHART-15.5 - Overlay layout

`layout="overlay"` draws every channel in one `ui-linked-line-chart__overlay` region named by the chart's text label (or its channel labels) instead of one plot per channel. The default `stacked` layout is unchanged. All channels share the x axis, viewport, cursors, markers, fixed references and context menu of one viewport. `channelHeight` sets the plot's height, 320 pixels by default.

Each channel, or each group of channels that name the same `yAxis` with the same `unit` and `yScale`, has its own left axis in channel order, the innermost drawing the grid. A shared axis spans every member's `yRange` or data extent and uses the first member's `formatY`. Each axis is a `ui-linked-line-chart__y-axis` group titled with its unit (or channel label) in `ui-linked-line-chart__axis-title`. A one-channel axis publishes its channel's `data-series`, the channel's position in `channels`. A shared axis publishes none. Each channel's traces, band, baseline and threshold sit in a `ui-linked-line-chart__series` group that publishes the same `data-series` and `data-key`, so a stylesheet can color the channel consistently.

A vertical legend beside the plot holds one `ui-linked-line-chart__legend-group` per channel, with the same `data-series`. Each group is a vertical `ChartLegend` named after the channel, with a toggle for every layer the channel draws. A channel's `legend.labels` names its layers first. Otherwise the measured trace takes the channel label and unit, and the others take the provider's `chartComparison`, `chartBand`, `chartBaseline` and `chartThreshold` strings. Each layer toggles independently, and hovering or focusing a channel's toggle draws that channel above the others. The plot fills the `ui-linked-line-chart__surface` beside the legend.

Each cursor and marker draws once across the plot, with a `ui-linked-line-chart__dot` on each channel's reading, and its slider value names every channel's reading. X differentials draw once. Y differentials, measurement highlights and channel points draw against their own channel's axis. In the plot menu, each channel has a submenu of nearest-sample, minimum, maximum, crossing and band placements, plus its own minimum-and-maximum pair and ΔY differential.

Implementation: `src/components/chart/linked-overlay.tsx`, `src/components/chart/overlay-legend.tsx`, `src/components/chart/linked-model.ts`, `src/components/chart/placement-menu.ts`, `src/components/chart/differential-menu.ts`, `src/components/chart/chart-placement.tsx`, `labs/src/chart-overlay-cases.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/linked-overlay.test.tsx`, `e2e/chart-overlay.spec.ts`

### UIC-CHART-15.6 - Host-built readings

`readings="hidden"` leaves out the readings table so a host can build its own from the chart's controlled state. `highlights` takes `LinkedChartHighlight` values, such as those of the host's selected row, and emphasizes them as the built-in rows do, together with any selected built-in row. `onMarkSelect(mark)` reports a newly selected cursor (`{type: 'cursor', id}`), marker, differential pair or channel point after the chart commits it. Readout rows without a mark report nothing. `getPlotActions(target)` receives the menu's source x coordinate, plus the `channelId` of a stacked plot. It returns `LinkedChartAction` values (`id`, `label`, optional `isDisabled`, `onAction`), which the plot menu lists after its own entries. `sampleLinkedChannel(channel, x, xScale)` returns the reading a cursor at `x` shows for any view. It returns the acquired sample at its coordinate, or an `interpolated` value along the plotted segment, and `null` across a gap, outside the samples or off a logarithmic axis.

Implementation: `src/components/chart/linked-line-chart.tsx`, `src/components/chart/mark-selection.ts`, `src/components/chart/linked-actions.ts`, `src/components/chart/cursor-sampling.ts`
Verification: `src/components/chart/linked-overlay.test.tsx`, `src/components/chart/cursor-sampling.test.ts`, `e2e/chart-overlay.spec.ts`

### UIC-CHART-15.7 - Y-axis zoom

`allowsYZoom` lets a reader zoom a y axis: Ctrl+wheel over the axis's gutter, the space left of the plot, zooms that axis around the amplitude under the pointer, by 0.8 per step in and 1.25 out, counted as Ctrl+wheel steps over the plot (UIC-CHART-14.1). A stacked plot's gutter belongs to its channel's axis. An overlay divides its gutter equally among its axes in channel order, so each axis's strip ends at its own axis line, and channels sharing an axis zoom together. Zooming leaves the x range and every other y range unchanged. Zooming out stops at the axis's full range, the span of its members' `yRange` or data extent, sliding the view back inside it. A wheel without Ctrl scrolls the page, a Ctrl+wheel over the plot zooms x, and without `allowsYZoom` a Ctrl+wheel over a gutter zooms x as before.

`yRanges`, `defaultYRanges` and `onYRangesChange` hold the visible ranges as a map from the opaque string returned by `getYAxisKey(channel, layout)` to a range in source units. Named overlay axes share a key only when their `yAxis`, unit and scale agree. Each other axis is keyed by channel id, separately from named axes. Zoom, pan and reset use the same keys. A range replaces its axis's full range until the reader zooms or resets. Invalid ranges, such as nonpositive limits on a logarithmic axis, are ignored. `onYRangesChange(ranges)` reports every zoomed or moved axis after each change, leaving out axes back at their full range. The keyboard's plot menu has Reset vertical axes (`chartResetYAxes`), which clears every range and is disabled while no axis is changed, and each axis's own menu (UIC-CHART-15.9) has Reset axis (`chartResetYAxis`) for that axis. A host resets a controlled chart by passing an empty map.

A channel's samples shall be ordered, and its home extent found, once per `channels`: a y zoom step or a height change builds the axes again from those extents without sorting or scanning any sample, and measuring a view reuses the channel's ordered band. Grouping channels and combining their home extents shall take one pass over the channels.

Implementation: `src/components/chart/use-y-zoom.ts`, `src/components/chart/y-zoom.ts`, `src/components/chart/linked-model.ts`, `src/components/chart/linked-channel.ts`, `src/components/chart/linked-line-chart.tsx`, `src/components/chart/use-plot-pointer.ts`, `labs/src/chart-overlay-cases.tsx`
Verification: `src/components/chart/y-zoom.test.ts`, `src/components/chart/use-y-zoom.test.tsx`, `src/components/chart/linked-channel.test.ts`, `e2e/chart-overlay.spec.ts`

### UIC-CHART-15.8 - Y-axis pan and zero snap

`allowsYPan` lets a reader move a y axis: Ctrl+drag (or Cmd+drag) over the axis's gutter strip, as UIC-CHART-15.7 divides it, slides that axis's visible range with the pointer, keeping its span in the displayed scale, so the value under the pointer stays under it. The range may leave the axis's full range, past the data, and later zooming out stops at the wider of the two. The x range and every other axis are unchanged, channels sharing an axis move together, and the viewport's `data-gesture` is `move-axis` during the drag. The result is an ordinary `yRanges` entry: `onYRangesChange` reports it, a controlled host keeps it, and the resets clear it. On macOS the Control+press that starts the drag opens no context menu. Off by default; without it a Ctrl+drag over a gutter acts as a drag over the plot.

While a linear axis moves, its zero snaps to the plot's vertical middle and to the zero of every other linear axis of the same plot whose view holds zero (in an overlay; a stacked plot has the middle only) when it comes within 8 pixels, the nearest target winning. Holding Alt drags without snapping. While snapped, a dashed `ui-linked-line-chart__zero-guide` line crosses the plot at the target height, until the drag ends or leaves the snap. A logarithmic axis, which has no zero, moves without snapping.

Implementation: `src/components/chart/y-zoom.ts`, `src/components/chart/use-y-zoom.ts`, `src/components/chart/use-viewport-drag.ts`, `src/components/chart/zero-guide.tsx`, `src/components/chart/linked-overlay.tsx`, `src/components/chart/linked-lane.tsx`, `labs/src/chart-overlay-cases.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/y-zoom.test.ts`, `src/components/chart/y-pan.test.tsx`, `e2e/chart-overlay.spec.ts`

### UIC-CHART-15.9 - Menus by region

The context menu a pointer opens depends on where it opens. Inside the data area it is the plot menu: placement, cursors, markers, differentials, zoom between cursors, the host's actions and Reset view. Below the plot, over the x axis, it holds Zoom between cursors and Reset view. Over a y axis's gutter strip it holds that axis's own actions: with `allowsYPan`, on a linear axis, Center zero (`chartCenterZero`), which moves the axis, keeping its span, so zero sits at the plot's middle, and Align zero with each other axis of the plot whose view holds zero (`chartAlignZero`, named by its channel's label and unit as the legend names it, or a shared axis's unit); on an amplitude axis Set range… (`chartSetRange`, UIC-CHART-15.11); then Reset axis, which a state axis offers only with y zoom or pan. A bus axis leads with its radix (UIC-CHART-18.5). A gutter with none of these opens the plot menu.

A keyboard menu (Shift+F10 or the Context Menu key on the viewport) has no position, so it holds the plot menu and every axis action: a Vertical axes (`chartYAxes`) submenu with each amplitude axis's own entries (every axis's with `allowsYPan`), then Reset vertical axes.

Implementation: `src/components/chart/chart-viewport.tsx`, `src/components/chart/region-menu.ts`, `src/components/chart/y-axis-menu.ts`, `src/components/chart/placement-menu.ts`
Verification: `src/components/chart/y-pan.test.tsx`, `e2e/chart-overlay.spec.ts`

### UIC-CHART-15.10 - Rows

`layout="rows"` shall draw every channel as a compact row of one plot, `rowHeight` pixels tall (32 by default, 16 at least, whole pixels), in the `ui-linked-line-chart__rows` section: each row's name (`ui-linked-line-chart__row-name`, its label and unit) at the start of a gutter that only widens, so zooming or streaming never moves the plot, a `ui-linked-line-chart__row-separator` rule between rows, one x axis below the last row with its grid through every row, and the cursor names once above the first row. Rows take amplitude and state channels alike, each keyed by channel id as UIC-CHART-15.7 keys a stacked channel, and a host adds and removes them between renders. The root's `data-layout` is `rows`.

An amplitude row shall show its channel's `yRange` when it fixes one. Otherwise its home range fits its samples in view, padded by a tenth of the span they take each way (of their decades on a logarithmic axis, which counts only positive values), so it follows the x view. It draws a small y axis with its lowest and highest nice tick in view, or its range's ends when fewer than two fit, to three significant digits or as many more as tell them apart, whose labels stay inside the row. Its trace is clipped to its row. With `allowsYZoom` and `allowsYPan` the row's gutter zooms and moves its axis as UIC-CHART-15.7 and 15.8 describe, and the gutter's menu is its row's axis menu (UIC-CHART-15.9); a reset returns the row to its fit.

Implementation: `src/components/chart/linked-rows.tsx`, `src/components/chart/rows-model.ts`, `src/components/chart/use-linked-layout.ts`, `src/components/chart/linked-model.ts`, `src/components/chart/linked-surface.tsx`, `labs/src/chart-signal-cases.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/rows-model.test.ts`, `src/components/chart/linked-rows.test.tsx`, `e2e/chart-signals.spec.ts`

### UIC-CHART-15.11 - Set range

Set range… on an amplitude axis's menu shall open a small dialog, `chartSetRangeTitle` titled and described by the axis's name, whose `ui-linked-line-chart__range-fields` slot holds Minimum and Maximum number fields side by side, filled with the axis's visible range to at least four significant digits, and one decimal more than a fifth of the range takes, so close ends differ; bounds that need more decimals than a number field shows (20) keep those figures, and the fields show significant digits, so a tiny range never reads 0 to 0. The minimum takes focus with its text selected. Apply (`chartApplyRange`, also Enter in a bound, UIC-DIALOG-6.4, or Control+Enter or Command+Enter, which first reads the typed text, UIC-NUMBER-FIELD-2.1) makes the typed bounds the axis's range as zoom does (UIC-CHART-15.7), reported through `onYRangesChange`, and closes the dialog; a bound left as filled keeps the exact visible value. Apply is disabled, with the reason as the dialog's error, while a bound is empty (`chartRangeMissing`), the minimum is not below the maximum (`chartRangeOrder`) or a logarithmic axis's minimum is not above zero (`chartRangeLog`). Cancel and Escape change nothing. Reset axis returns the axis to its full range. It needs neither `allowsYZoom` nor `allowsYPan`.

Implementation: `src/components/chart/axis-range-dialog.tsx`, `src/components/chart/axis-range.ts`, `src/components/chart/y-axis-menu.ts`, `src/components/chart/use-y-zoom.ts`, `labs/reference/chart.css`
Verification: `src/components/chart/axis-range.test.ts`, `src/components/chart/axis-range-dialog.test.tsx`, `e2e/chart-signals.spec.ts`

## UIC-CHART-16 - Event chart

### UIC-CHART-16.1 - Exact numeric points and intervals

`EventChart` accepts `events` with stable `id`, `label`, numeric `start` and optional inclusive `end`. A zero-length interval draws as a point. Valid events sort by start and retain input order at ties. Visible marks share a roving tab stop with Left/Right and Home/End navigation. Hover and keyboard focus reveal event details. `renderTooltip({ event, start, end })` replaces the tooltip's content, as `renderTooltip` does on the other charts: it receives the original item and its start and end as the chart writes them (`end` is `undefined` for a point). Names and table rows include the numeric endpoints alongside a differing `formatX` result so rounded labels preserve distinguishable details. Coincident events have separate identities and table rows. The chart supports the shared numeric viewport and Chart frame.

Implementation: `src/components/chart/event-chart.tsx`, `src/components/chart/chart-points.tsx`, `labs/src/chart-measurement-cases.tsx`
Verification: `src/components/chart/event-chart.test.tsx`, `e2e/chart-measurements.spec.ts`

## UIC-CHART-17 - Color legend

### UIC-CHART-17.1 - Ramp, ticks and swatches

`ColorLegend` shall render a read-only `ui-color-legend` key to a host's numeric colors, publishing `orientation` (`vertical`, bottom to top, by default, or `horizontal`, left to right) in `data-orientation`. The host samples its palette at `stops` (positions from 0 to 1 and CSS colors) and names `ticks` in the same coordinates, already formatted for its data; the legend converts no value. Stops and ticks with a position that is not finite are left out, the others clamp to 0–1 and sort, and of several at one position the first given stays; a tick whose label is blank is left out. The `ui-color-legend__ramp` exposes the stops as `--ui-color-legend-ramp`, a CSS `linear-gradient` toward the top or the right whose first and last colors reach the ends. Each tick is a `ui-color-legend__tick` holding a `ui-color-legend__tick-label`, and each of `lines` (positions from 0 to 1, for marks the host makes on the data; others are left out) a `ui-color-legend__line`, both placed by `--ui-color-legend-position`, a percentage along the ramp. `swatches` keys values outside the ramp, such as missing or out-of-range ones, in a `ui-color-legend__swatches` list under it: each `ui-color-legend__swatch-item` holds a decorative `ui-color-legend__swatch`, which exposes its `color` as `--ui-color-legend-swatch-color` or draws the host's `pattern` (publishing `data-pattern`), and a `ui-color-legend__swatch-label`.

Implementation: `src/components/chart/color-legend.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/color-legend.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-17.2 - Name, description and fitting

The legend shall be an image (`role="img"`) named by `label`, followed by `unit` in brackets when given (`Room [°C]`), which a `ui-color-legend__title` also shows, and described by every tick label and then every swatch label, in order, so a reader hears every name even where a label has no room to show. It takes no focus. Tick labels that would overlap one already shown, or come within four pixels of it, are marked `data-hidden`, the two end labels first and then the others in order, whenever the legend's size or ticks change; the reference stylesheet hides them.

Implementation: `src/components/chart/color-legend.tsx`
Verification: `src/components/chart/color-legend.test.tsx`, `e2e/chart.spec.ts`

### UIC-CHART-17.3 - No data

With fewer than two stops or no tick left after 17.1, the legend shall draw no ramp, show the provider's `noData` string in a `ui-color-legend__empty` slot instead, describe itself by it (then the swatches) and publish `data-empty`.

Implementation: `src/components/chart/color-legend.tsx`
Verification: `src/components/chart/color-legend.test.tsx`

## UIC-CHART-18 - State channels

### UIC-CHART-18.1 - States and samples

A `LinkedLineChart` channel with `states` (`LinkedChartState`: a `label`, an optional `tone` and `isFloating` for a high-impedance state) shall be a state channel: each sample's `y` is the index of its state, held from that sample to the next; a `y` that is no index of the list (past it, negative, fractional or null) is a gap that ends the run before it. Any list works: 0 and 1, OFF, ON and Hi-Z, a mode's names. A state channel draws no reference, band, baseline or threshold, and its axis is linear whatever its `yScale`. `sampleLinkedChannel` and the measurement context's `sampleAt` read a state channel's held sample, whose `state` is its index and whose `y` is the level it draws at; across a gap there is no reading.

Implementation: `src/components/chart/linked-states.ts`, `src/components/chart/ordered-channel.ts`, `src/components/chart/cursor-sampling.ts`
Verification: `src/components/chart/linked-states.test.ts`, `src/components/chart/linked-state-chart.test.tsx`

### UIC-CHART-18.2 - Steps and segments

`stateStyle="steps"` (the default) shall draw a level per solid state, bottom to top in list order, and floating states halfway between the lowest and highest solid level (half a level higher where that is a level), each a `ui-linked-line-chart__state` path, dashed (`data-floating`) for a floating one, joined by a `ui-linked-line-chart__state-edge` path; edges within one pixel column merge into one, and runs under a pixel draw only their edges, so a dense trace stays a solid block. The axis's ticks name the levels in view, states sharing a level joined by a slash. `stateStyle="segments"` shall draw one band of bus-style `ui-linked-line-chart__segment` shapes pointed at each change, a floating run as a dashed middle line, and runs under 2 pixels as one `ui-linked-line-chart__segment-edge` line for each pixel column, the last run there drawn; its axis has no ticks. Each path publishes `data-state` (the index, or `value` for a bus value) and the state's `data-tone`, which a stylesheet draws instead of the channel's color; the group around them is `ui-linked-line-chart__states` with `data-style` and, while the channel is emphasized, `data-highlighted`.

Implementation: `src/components/chart/state-runs.ts`, `src/components/chart/state-lane.ts`, `src/components/chart/linked-state-trace.tsx`, `src/components/chart/linked-model.ts`, `labs/src/chart-signal-cases.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/linked-states.test.ts`, `src/components/chart/linked-state-chart.test.tsx`, `e2e/chart-signals.spec.ts`

### UIC-CHART-18.3 - Names and readings

State names shall be written in their runs where they fit, as `ui-linked-line-chart__state-name` text with the run's `data-state` and `data-tone`: as steps above the level (below it at the plot's top), as segments centred in the visible part of the run and shortened to its first letter where the whole name does not fit. `stateNames="hidden"` leaves them to the readings and the axis, where a trace's levels say enough. Cursor readings, cursor values and the capture table write the state's name; B − A and peak-to-peak are empty for a state channel, and placements at a minimum, a maximum, a crossing or outside a band are unavailable for it. Cursors snap to its changes.

Implementation: `src/components/chart/state-marks.ts`, `src/components/chart/linked-state-trace.tsx`, `src/components/chart/linked-model.ts`, `src/components/chart/linked-readings.tsx`, `src/components/chart/linked-summary.ts`
Verification: `src/components/chart/linked-state-chart.test.tsx`, `e2e/chart-signals.spec.ts`

### UIC-CHART-18.4 - Holding the last state

A state channel's last state shall hold to the newest sample of all channels, in the drawing and the readings, so a channel that changed long ago still shows its state at the capture's end.

Implementation: `src/components/chart/state-runs.ts`, `src/components/chart/cursor-sampling.ts`, `src/components/chart/linked-line-chart.tsx`
Verification: `src/components/chart/linked-states.test.ts`, `src/components/chart/linked-state-chart.test.tsx`

### UIC-CHART-18.5 - Buses

A channel with `bus` (`LinkedChartBus`, `bits` wide, 1 to 64) shall decode a bus, drawn as segments: a sample with a `value` (a number or a bigint) is a word, one whose `y` names one of its `states` is a mark (a start, an acknowledgement, a stop), and any other is idle, with no segment until the next sample. Every sample starts a segment, so two equal words are two. Values are written in hexadecimal (the default, `0x` padded to the width), decimal or binary (`0b`, grouped by four), masked to the width, and only where the whole value fits, never shortened. `radix`, `defaultRadix` and `onRadixChange` hold the choice; the reader changes it from the bus axis's menu (a Radix group of Hexadecimal, Decimal and Binary, `chartRadixes` and `chartRadix`), which a pointer opens on the axis whether or not the host allows y zoom or pan, and the keyboard plot menu holds as a submenu named after the channel.

Implementation: `src/components/chart/linked-states.ts`, `src/components/chart/use-bus-radix.ts`, `src/components/chart/region-menu.ts`, `src/components/chart/placement-menu.ts`
Verification: `src/components/chart/linked-states.test.ts`, `src/components/chart/linked-state-chart.test.tsx`, `e2e/chart-signals.spec.ts`

### UIC-CHART-18.6 - Sampling points

`sampling` (`LinkedChartSampling`) shall mark where a channel is read: a `ui-linked-line-chart__sample-point` at each `rising` (the default), `falling` or `both` edge of the channel whose id is `clock`, `delay` later on the x axis. An edge is where the clock crosses the middle of its range: for a state clock at the sample, counting each solid state's level however it draws; for an amplitude clock interpolated, or at the first sample exactly on the middle. The chart knows no protocol: a bus mode is an edge and a delay, chosen per channel. Points draw on the level the channel holds, none on a floating state or a gap, and none while they would be closer than 4 pixels. `shape` sets their outline (`circle` by default, `square`, `diamond`, `triangle`, `cross`, `tick`), published as `data-shape`, and `tone` their `data-tone`; without one they take the sampled state's tone, else the channel's color.

Implementation: `src/components/chart/clock-edges.ts`, `src/components/chart/state-marks.ts`, `src/components/chart/linked-state-trace.tsx`
Verification: `src/components/chart/linked-states.test.ts`, `src/components/chart/linked-state-chart.test.tsx`, `e2e/chart-signals.spec.ts`

### UIC-CHART-18.7 - Memory by channel

What the chart remembers of a channel (its y range, its legend's hidden layers, the overlay channel drawn in front, a bus's radix) shall be kept by channel id, so a host that adds or removes channels between renders leaves every other channel's state where it was. State channels take every layout; in an overlay each has an axis of its own, whatever `yAxis` it names, and an overlay's axes make room for their titles.

Implementation: `src/components/chart/use-bus-radix.ts`, `src/components/chart/linked-model.ts`, `src/components/chart/linked-line-chart.tsx`
Verification: `src/components/chart/linked-state-chart.test.tsx`

## UIC-CHART-19 - Live streams

### UIC-CHART-19.1 - Streams

`appendLinkedSamples(samples, added, limit)` shall return a channel's samples with `added` appended, read in x order: a sample older than the newest before it, held or added, is left out, and keep the last `limit.keepLast` samples and those within `limit.keepSpan` of the newest in x. Each channel streams at its own rate: the host appends to each as its samples arrive and renders the chart with the channels as they stand. A state channel's last state holds to the newest sample of every channel (UIC-CHART-18.2); an amplitude trace stops at its own last sample.

Implementation: `src/components/chart/linked-stream.ts`
Verification: `src/components/chart/linked-stream.test.ts`

### UIC-CHART-19.2 - Following the newest sample

With `liveSpan`, `LinkedLineChart` shall follow the newest sample of every channel, showing the last `liveSpan` of x, and hold its view itself, ignoring `visibleRange` and `defaultVisibleRange`. A stream younger than the span fills the window from its oldest sample before the window moves. A `ui-linked-line-chart__live-toggle` toggle button (`chartLive`) in the chart's header, before the table toggle, is pressed while the view follows. A pan or zoom that leaves the newest sample out of view holds the view, reported through `onVisibleRangeChange`; once the stream drops the samples under a held view's start, the view slides forward at its width. A pan or zoom that keeps the newest sample in view follows again at the width the reader chose; pressing Live follows again at the current width; releasing it holds the view. Reset view follows again at `liveSpan`. Until the reader chooses a width, the view goes with `liveSpan` as it is now: a `liveSpan` given or changed after the chart mounts shows its last span of x at once, while a width the reader chose outlasts it.

Implementation: `src/components/chart/live-view.ts`, `src/components/chart/use-live-view.ts`, `src/components/chart/live-toggle.tsx`, `src/components/chart/linked-line-chart.tsx`, `src/components/chart/chart.tsx`, `labs/src/live-capture.tsx`, `labs/reference/chart.css`
Verification: `src/components/chart/live-view.test.ts`, `src/components/chart/linked-live.test.tsx`, `e2e/chart-signals.spec.ts`

## Hooks

| Hook                                  | Kind      | Values / Meaning                                           |
| ------------------------------------- | --------- | ---------------------------------------------------------- |
| `ui-chart`                            | root      |                                                            | The figure; also on every bar, line and donut chart.                                                                              |
| `ui-chart__header`                    | slot      |                                                            | The title and the view toggle.                                                                                                    |
| `ui-chart__title`                     | slot      |                                                            | The visible label, when `label` is set.                                                                                           |
| `ui-chart__view-toggle`               | slot      |                                                            | The toggle button that shows the table.                                                                                           |
| `ui-chart__summary`                   | slot      |                                                            | The text summary, visible with `showSummary`.                                                                                     |
| `ui-chart__body`                      | slot      |                                                            | The drawing's container, in the chart view.                                                                                       |
| `ui-chart__plot`                      | slot      |                                                            | The `<svg>` of a bar, line or donut chart.                                                                                        |
| `ui-chart__empty`                     | slot      |                                                            | The text shown instead of a plot with no drawn value.                                                                             |
| `ui-chart__table`                     | slot      |                                                            | The table view, alongside `ui-prose-table`.                                                                                       |
| `ui-chart__tooltip`                   | slot      |                                                            | The tooltip panel of the hovered or focused value, alongside `ui-tooltip`.                                                        |
| `ui-chart__tooltip-title`             | slot      |                                                            | The value's category or x value.                                                                                                  |
| `ui-chart__tooltip-swatch`            | slot      |                                                            | The decorative mark of the series' color slot.                                                                                    |
| `ui-chart__tooltip-label`             | slot      |                                                            | The series' label.                                                                                                                |
| `ui-chart__tooltip-value`             | slot      |                                                            | The formatted value.                                                                                                              |
| `ui-chart__references`                | slot      |                                                            | The group of reference lines and bands, under the values.                                                                         |
| `ui-chart__reference`                 | slot      |                                                            | One reference: its line or band.                                                                                                  |
| `ui-chart__reference-line`            | slot      |                                                            | A reference line across the plot.                                                                                                 |
| `ui-chart__reference-band`            | slot      |                                                            | A reference band across the plot.                                                                                                 |
| `ui-chart__reference-labels`          | slot      |                                                            | The group of the references' labels, over the values.                                                                             |
| `ui-chart__reference-label`           | slot      |                                                            | A reference's label.                                                                                                              |
| `ui-bar-chart`                        | root      |                                                            | `BarChart`'s figure, alongside `ui-chart`.                                                                                        |
| `ui-bar-chart__bar`                   | slot      |                                                            | One bar.                                                                                                                          |
| `ui-line-chart`                       | root      |                                                            | `LineChart`'s figure, alongside `ui-chart`.                                                                                       |
| `ui-line-chart__line`                 | slot      |                                                            | A series' line.                                                                                                                   |
| `ui-line-chart__area`                 | slot      |                                                            | The area under a series' line, for `variant="area"`.                                                                              |
| `ui-line-chart__point`                | slot      |                                                            | A point on a finite value.                                                                                                        |
| `ui-scatter-chart`                    | root      |                                                            | `ScatterChart`'s figure, alongside `ui-chart`.                                                                                    |
| `ui-scatter-chart__point`             | slot      |                                                            | One drawn observation.                                                                                                            |
| `ui-calendar-heatmap`                 | root      |                                                            | `CalendarHeatmap`'s figure, alongside `ui-chart`.                                                                                 |
| `ui-calendar-heatmap__cell`           | slot      |                                                            | A day's square.                                                                                                                   |
| `ui-calendar-heatmap__month`          | slot      |                                                            | A month's name above its first column.                                                                                            |
| `ui-calendar-heatmap__weekday`        | slot      |                                                            | A weekday's name beside its row.                                                                                                  |
| `ui-calendar-heatmap__legend`         | slot      |                                                            | The list of levels.                                                                                                               |
| `ui-calendar-heatmap__legend-item`    | slot      |                                                            | A level, or the missing or absent days.                                                                                           |
| `ui-calendar-heatmap__legend-swatch`  | slot      |                                                            | The item's decorative mark.                                                                                                       |
| `ui-calendar-heatmap__legend-label`   | slot      |                                                            | The values the item stands for.                                                                                                   |
| `ui-donut-chart`                      | root      |                                                            | `DonutChart`'s figure, alongside `ui-chart`.                                                                                      |
| `ui-donut-chart__slice`               | slot      |                                                            | One segment's ring slice.                                                                                                         |
| `ui-donut-chart__total`               | slot      |                                                            | The total in the middle.                                                                                                          |
| `ui-chart-axis`                       | root      |                                                            | `ChartAxis`'s `<g>`.                                                                                                              |
| `ui-chart-axis__line`                 | slot      |                                                            | The axis line.                                                                                                                    |
| `ui-chart-axis__tick`                 | slot      |                                                            | A tick mark.                                                                                                                      |
| `ui-chart-axis__label`                | slot      |                                                            | A tick label.                                                                                                                     |
| `ui-chart-axis__grid`                 | slot      |                                                            | A grid line across the drawing.                                                                                                   |
| `ui-chart__plot-frame`                | slot      |                                                            | Container for a positioned legend and its plot.                                                                                   |
| `ui-chart__legend`                    | slot      |                                                            | Positioned legend inside the plot frame.                                                                                          |
| `data-placement`                      | attribute | `ChartLegendPlacement`                                     | Requested legend position.                                                                                                        |
| `data-swatch`                         | attribute | `line`, `dashed`, `band`                                   | Geometry represented by a legend swatch.                                                                                          |
| `data-highlighted`                    | state     | `true`                                                     | Trace, reference, point, cursor or marker emphasized by the current row.                                                          |
| `ui-chart-legend`                     | root      |                                                            | `ChartLegend`'s group.                                                                                                            |
| `ui-chart-legend__item`               | slot      |                                                            | A series' toggle button.                                                                                                          |
| `ui-chart-legend__swatch`             | slot      |                                                            | The item's decorative color mark.                                                                                                 |
| `ui-chart-legend__label`              | slot      |                                                            | The item's label.                                                                                                                 |
| `data-view`                           | state     | `chart`, `table`                                           | The view the chart shows.                                                                                                         |
| `data-layout`                         | attribute | `grouped`, `stacked`, `overlay`, `rows`                    | How a bar chart sets out a category's bars; `overlay` or `rows` on a one-plot linked chart.                                       |
| `data-orientation`                    | attribute | `vertical`, `horizontal`                                   | The direction of a bar chart's bars or a color legend's ramp; also on the legend group.                                           |
| `data-variant`                        | attribute | `line`, `area`                                             | Lines, or lines over areas.                                                                                                       |
| `data-points`                         | attribute | `all`, `active`                                            | Which line chart points show at rest.                                                                                             |
| `data-alone`                          | state     | `true`                                                     | A line chart point with no neighbour in its run.                                                                                  |
| `data-position`                       | attribute | `bottom`, `left`                                           | The edge an axis runs along.                                                                                                      |
| `data-kind`                           | attribute | `line`, `band`                                             | A reference's shape.                                                                                                              |
| `data-axis`                           | attribute | `x`, `y`                                                   | Axis of a reference or differential cursor. Y runs up the plot and X across it.                                                   |
| `data-series`                         | attribute |                                                            | The position of a mark's series, from 0.                                                                                          |
| `data-tone`                           | attribute | `neutral`, `info`, `success`, `warning`, `danger`          | A series' or reference's tone, when it has one.                                                                                   |
| `data-level`                          | attribute |                                                            | A heatmap day's or legend swatch's intensity level, from 0 to `levels`.                                                           |
| `data-state`                          | attribute | `value`, `missing`, `absent`                               | Whether a heatmap day has a value, was given without one, or was not given; on a linked state mark, its state's index or `value`. |
| `data-outlier`                        | attribute | `low`, `high`                                              | A heatmap value beyond its bounds, drawn at the nearest level.                                                                    |
| `data-active`                         | state     | `true`                                                     | The value hovered or focused, whose tooltip shows.                                                                                |
| `data-empty`                          | state     | `true`                                                     | The chart draws no value.                                                                                                         |
| `data-selected`                       | state     | `true`                                                     | A shown series' legend item, or the view toggle while the table shows (React Aria).                                               |
| `data-hovered`                        | state     | `true`                                                     | The pointer is over a legend item or the view toggle (React Aria).                                                                |
| `data-pressed`                        | state     | `true`                                                     | A legend item or the view toggle is pressed (React Aria).                                                                         |
| `data-focused`                        | state     | `true`                                                     | A legend item or the view toggle has focus (React Aria).                                                                          |
| `data-focus-visible`                  | state     | `true`                                                     | A legend item or the view toggle has keyboard focus (React Aria).                                                                 |
| `data-disabled`                       | state     | `true`                                                     | A legend item or the view toggle is disabled (React Aria).                                                                        |
| `ui-sparkline`                        | root      |                                                            | The `<svg>` (`role="img"`).                                                                                                       |
| `ui-sparkline__area`                  | slot      |                                                            | The filled area, for `variant="area"`.                                                                                            |
| `ui-sparkline__line`                  | slot      |                                                            | The line through the values.                                                                                                      |
| `ui-sparkline__dot`                   | slot      |                                                            | A finite value with no finite neighbour.                                                                                          |
| `ui-sparkline__marker`                | slot      |                                                            | A dot on a marked value.                                                                                                          |
| `data-variant`                        | attribute | `line`, `area`                                             | Line or filled area.                                                                                                              |
| `data-marker`                         | attribute | `min`, `max`, `last`                                       | Which value a marker marks.                                                                                                       |
| `data-empty`                          | state     | `true`                                                     | The series has no finite value.                                                                                                   |
| `ui-chart__viewport`                  | slot      |                                                            | Focusable plot and context menu target.                                                                                           |
| `ui-event-chart`                      | root      |                                                            | Numeric event figure.                                                                                                             |
| `ui-event-chart__event`               | slot      |                                                            | Individually focusable point or interval.                                                                                         |
| `ui-linked-line-chart`                | root      |                                                            | Linked numeric channels.                                                                                                          |
| `ui-linked-line-chart__channel`       | slot      |                                                            | Named channel region.                                                                                                             |
| `ui-linked-line-chart__line`          | slot      |                                                            | Measured trace.                                                                                                                   |
| `ui-linked-line-chart__comparison`    | slot      |                                                            | Reference trace.                                                                                                                  |
| `ui-linked-line-chart__envelope`      | slot      |                                                            | Sampled error band.                                                                                                               |
| `ui-linked-line-chart__cursor`        | slot      |                                                            | Movable cursor.                                                                                                                   |
| `ui-linked-line-chart__delta-band`    | slot      |                                                            | Shaded pair interval with `data-key`, `data-axis` and `data-highlighted`.                                                         |
| `ui-linked-line-chart__delta-value`   | slot      |                                                            | Signed difference and its formatted endpoints.                                                                                    |
| `ui-linked-line-chart__differential`  | slot      |                                                            | Differential endpoint slider, guide and diamond.                                                                                  |
| `data-endpoint`                       | attribute | `from`, `to`                                               | Start or end of a differential pair.                                                                                              |
| `data-snapped`                        | state     | `true`                                                     | Endpoint follows a source.                                                                                                        |
| `ui-linked-line-chart__marker`        | slot      |                                                            | Movable marker.                                                                                                                   |
| `ui-linked-line-chart__measurements`  | slot      |                                                            | Scrollable table of cursor, reference and point readings.                                                                         |
| `ui-linked-line-chart__position`      | slot      |                                                            | In-place movable position editor.                                                                                                 |
| `data-display-value`                  | attribute |                                                            | Saved cursor name or formatted position that sizes the readout cell.                                                              |
| `ui-linked-line-chart__mark-name`     | slot      |                                                            | Keyboard context menu target for a cursor reading row.                                                                            |
| `ui-linked-line-chart__x-label`       | slot      |                                                            | Visible horizontal axis title for one channel.                                                                                    |
| `ui-linked-line-chart__row-action`    | slot      |                                                            | Keyboard selection button in a fixed or calculated row.                                                                           |
| `ui-linked-line-chart__sample-ring`   | slot      |                                                            | Ring on a selected measurement sample.                                                                                            |
| `ui-linked-line-chart__range`         | slot      |                                                            | Selected measurement interval in source coordinates.                                                                              |
| `ui-linked-line-chart__baseline`      | slot      |                                                            | A channel's horizontal resting level.                                                                                             |
| `ui-linked-line-chart__overlay`       | slot      |                                                            | Region of an overlay plot and its legend.                                                                                         |
| `ui-linked-line-chart__rows`          | slot      |                                                            | Region of a rows plot.                                                                                                            |
| `ui-linked-line-chart__row-name`      | slot      |                                                            | A row's name in the gutter.                                                                                                       |
| `ui-linked-line-chart__row-separator` | slot      |                                                            | The rule between two rows.                                                                                                        |
| `ui-linked-line-chart__range-fields`  | slot      |                                                            | The Set range dialog's two bounds.                                                                                                |
| `ui-linked-line-chart__live-toggle`   | slot      |                                                            | The Live toggle of a chart with `liveSpan`.                                                                                       |
| `ui-linked-line-chart__surface`       | slot      |                                                            | Overlay plot area beside the legend, measured for the plot width.                                                                 |
| `ui-linked-line-chart__series`        | slot      |                                                            | One channel's drawing in an overlay, with `data-series` and `data-key`.                                                           |
| `ui-linked-line-chart__y-axis`        | slot      |                                                            | One overlay y axis, with `data-series` when it serves one channel.                                                                |
| `ui-linked-line-chart__axis-title`    | slot      |                                                            | Unit or channel label above an overlay y axis.                                                                                    |
| `ui-linked-line-chart__zero-guide`    | slot      |                                                            | Dashed line at the height a moving y axis's zero snapped to.                                                                      |
| `ui-linked-line-chart__legend-group`  | slot      |                                                            | One channel's vertical legend in an overlay, with `data-series` and `data-key`.                                                   |
| `ui-linked-line-chart__dot`           | slot      |                                                            | A cursor's reading on one overlay channel, with `data-series`.                                                                    |
| `ui-linked-line-chart__point`         | slot      |                                                            | Named fixed channel point.                                                                                                        |
| `ui-linked-line-chart__fixed-label`   | slot      |                                                            | Fixed annotation label in the readout.                                                                                            |
| `ui-linked-line-chart__sample-x`      | slot      |                                                            | Secondary endpoint names or coordinates of a differential pair.                                                                   |
| `ui-linked-line-chart__states`        | slot      |                                                            | A state channel's drawing, with `data-style` and `data-highlighted`.                                                              |
| `ui-linked-line-chart__state`         | slot      |                                                            | A state's levels as steps, with `data-state`, `data-tone` and `data-floating`.                                                    |
| `ui-linked-line-chart__state-edge`    | slot      |                                                            | The edges between a state channel's levels.                                                                                       |
| `ui-linked-line-chart__segment`       | slot      |                                                            | A state's or bus value's segments, with `data-state`, `data-tone` and `data-floating`.                                            |
| `ui-linked-line-chart__segment-edge`  | slot      |                                                            | Segments too narrow to draw, one line a pixel column.                                                                             |
| `ui-linked-line-chart__state-name`    | slot      |                                                            | A state's name or bus value written in its run.                                                                                   |
| `ui-linked-line-chart__sample-point`  | slot      |                                                            | Where a channel is read, with `data-shape`, `data-state` and `data-tone`.                                                         |
| `data-style`                          | attribute | `steps`, `segments`                                        | How a state channel draws.                                                                                                        |
| `data-floating`                       | state     | `true`                                                     | A floating (high-impedance) state's path.                                                                                         |
| `data-shape`                          | attribute | `circle`, `square`, `diamond`, `triangle`, `cross`, `tick` | A sampling point's outline.                                                                                                       |
| `data-mark-id`                        | attribute |                                                            | Internal typed identity on a movable mark.                                                                                        |
| `data-coordinate`                     | attribute |                                                            | Source coordinate on the mark’s axis.                                                                                             |
| `data-dragging`                       | state     | `true`                                                     | The movable cursor or marker being dragged in this channel.                                                                       |
| `data-gesture`                        | attribute |                                                            | Available or active pointer gesture on a numeric viewport.                                                                        |
| `data-range-start`                    | attribute |                                                            | First visible x coordinate on the viewport.                                                                                       |
| `data-range-end`                      | attribute |                                                            | Last visible x coordinate on the viewport.                                                                                        |
| `ui-chart__selection`                 | slot      |                                                            | Preview of a horizontal zoom selection.                                                                                           |
| `data-x-scale`                        | attribute | `linear`, `log`                                            | Numeric x scale on the event or linked chart root.                                                                                |
| `data-y-scale`                        | attribute | `linear`, `log`                                            | Amplitude scale of a linked channel.                                                                                              |
| `data-key`                            | attribute |                                                            | Host key on a channel, fixed point or legend swatch.                                                                              |
| `ui-color-legend`                     | root      |                                                            | `ColorLegend`'s image.                                                                                                            |
| `ui-color-legend__title`              | slot      |                                                            | The label and unit.                                                                                                               |
| `ui-color-legend__ramp`               | slot      |                                                            | The bar of colors.                                                                                                                |
| `ui-color-legend__line`               | slot      |                                                            | A line across the ramp.                                                                                                           |
| `ui-color-legend__tick`               | slot      |                                                            | A tick mark along the ramp.                                                                                                       |
| `ui-color-legend__tick-label`         | slot      |                                                            | A tick's label.                                                                                                                   |
| `ui-color-legend__swatches`           | slot      |                                                            | The list of swatches.                                                                                                             |
| `ui-color-legend__swatch-item`        | slot      |                                                            | A swatch and its label.                                                                                                           |
| `ui-color-legend__swatch`             | slot      |                                                            | A swatch's decorative mark.                                                                                                       |
| `ui-color-legend__swatch-label`       | slot      |                                                            | A swatch's label.                                                                                                                 |
| `ui-color-legend__empty`              | slot      |                                                            | The no-data notice.                                                                                                               |
| `data-pattern`                        | state     | `true`                                                     | A swatch that draws the host's pattern.                                                                                           |
| `data-hidden`                         | state     | `true`                                                     | A color legend tick label with no room to show.                                                                                   |
| `--ui-color-legend-ramp`              | property  |                                                            | The ramp's gradient.                                                                                                              |
| `--ui-color-legend-position`          | property  |                                                            | A tick's or line's place along the ramp, as a percentage.                                                                         |
| `--ui-color-legend-swatch-color`      | property  |                                                            | A swatch's color.                                                                                                                 |
