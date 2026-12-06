---
'@flamboyantengineer/ui-components': minor
---

Charts, Timeline, DiagramCanvas and PdfViewer (review 5, slice G).

- `Timeline`: `today` is replaced by `getNow` and `timeZone`, read like the rest of the library. `onItemChange(next, previous)` receives the whole moved or resized item and the item before (a milestone's `next` has no `end`); `canChangeItem(item, change)` vetoes a move or resize per item; `TimelineItemChange` is now the kind of change, `'move' | 'resize'`. A press with up to 3 px of jitter no longer moves an item, and a drag step or selection toggle renders only the item it changes.
- `LinkedLineChart`: one cursor collection keyed by id. `cursors`, `defaultCursors` and `onCursorsChange(cursors)` replace the cursor pair props and `cursorList`, `defaultCursorList` and `onCursorListChange`; `LinkedChartCursor` is `{ id, label?, value, isPermanent? }`, and cursor endpoints and marks are `{ type: 'cursor', id }`. A pinch adds up to whole zoom steps, Command with the wheel zooms like Ctrl, and a y zoom step no longer re-sorts the samples.
- `ScatterChart`: `xRange` and `yRange` (`[low, high]`, either end open) replace `minX`, `maxX`, `minY` and `maxY`; `formatAxisValue(value, axis)` writes the tick labels. `ScatterChart`, `DonutChart` and `CalendarHeatmap` take `formatValue` and `renderTooltip` like the other charts.
- Point charts: a hover re-renders only the points whose state changes.
- `PdfViewer`: `zoom` holds the zoom for a caller that owns it, and `onZoomChange(zoom, percent)` reports the requested zoom (a percentage or a fit mode) with its percent. Search asks again for the text of pages whose request failed on each new query.
- `DiagramCanvas`: a release or wheel that arrives before the next render keeps its last step.
