---
'@flamboyantengineer/ui-components': patch
---

Charts no longer download the full `Table` with their drawing: the table view of a chart with more than 100 rows loads it when the reader first opens one, and shows the first 100 rows until it arrives. An event chart and a linked line chart without values show the "No data" note in the `ui-chart__empty` slot, as the other charts do.

`ImageHotspots`, `DiagramCanvas` and `MediaViewer` no longer download the zoom control's preset menu, and `ExpressionField` and `MathField` no longer download the code editor's find bar: none of them could open it.

`Markdown` that streams in draws only the items or rows a chunk added to or changed in a list or table, so a long one no longer costs more with each chunk; `renderNode` is no longer called again for the unchanged ones.

`CompletionList`, and with it the completions of the text fields, the code editor and the message composer, draws only the options near its view once there are more than 100, in the new `ui-completion-list__window` slot for the rest, and moving the active option draws two options instead of all of them.

`HtmlMarkup` keeps its drawn content while its markup, policy, images and `renderElement` stay the same, so a parent's render costs nothing.

Math in a message or a comment takes a tab stop only when it is wider than its box, as `MathPreview` does, and a preview is measured again once the fonts load.
