---
'@flamboyantengineer/ui-components': minor
---

A press inside a popover, dialog or menu opened from a diagram node or a `useCanvasViewport` drawing stays with that overlay: text there can be selected, fields take focus, and no node moves and nothing pans. The same holds for every other drag surface of the library.

`SvgMarkup` bounds what a drawing's references draw: markup whose nested `use`, `mask`, `pattern`, `clipPath`, `marker` or `filter` references would paint more than 10,000 extra elements, or that draws itself, loses those references instead of freezing the page.

`Timeline` and `CalendarHeatmap` no longer freeze the page over a placeholder date. A timeline without a `range` spans at most 2,000 units of its scale, and a heatmap takes at most twenty years from its days, both where most of the data is. A given `range`, or a heatmap's `start` and `end` together, draw as given.

The reference stylesheet tells states apart in forced colors (Windows high contrast): switches, chosen segments, days, tags and pressed buttons take the system selection colors, progress bars, meters and sliders outline their track and fill it, and data colors keep their own.

Charts: in a zoomed or scaled page the linked and event charts pan, select, zoom and open their menu at the x under the pointer. In right-to-left reading axis labels keep their side of the axis, minus signs lead, and a corner legend stays in the corner chosen for the data: `start` is the left of a plot and `end` its right.

A chart narrows again with a flex item or grid track that had grown with it, and so do a state machine's sequence view, `ImageHotspots` and a virtualized `Table`. Small values keep the digits that tell them apart (`0.0002`, no longer `0`), and the linked chart writes readings, coordinates and differences without rounding noise and in the provider's locale. A time axis over less than a minute ticks seconds (`TimeTickUnit` gains `second`), and a clock axis over a midnight dates its first tick and its midnights. A linked chart no longer reads the unchanged channels again when one streams, and cuts traces at the edges of a deep zoom. Its position editor opens with the number it reads back. A sampled line chart keeps the focused value and the open tooltip while samples arrive. A table view of more than 100 rows draws the rows in view and scrolls.

`ActionRow` and `OverflowList` take hidden actions back when their container grows. The reference stylesheet keeps the width of popovers, hover cards and tooltips on a page scrolled sideways, breaks long addresses inside toasts, banners, empty states, cards, popovers and field messages, and gives calendar, timeline, diff, merge and code lines a height that follows the browser's font size.

`MediaViewer` leaves the keys of a dialog opened from its content to that dialog.

`PdfViewer` keeps the text and overlay of a page that left the view while it holds the reader's selection or focus, so Copy gives the whole selection.

`Attachment`, `FileUpload`, `FileField` and `MediaViewer` show and speak file names without the characters that turn the direction of text, in a `bdi`, so a name cannot hide its extension. Downloads and callbacks keep the name as given.

`ProgressBar` no longer rounds its default percentage up to 100% before the work is complete. A text area that grows with its text follows a new font size. The search pane's Ctrl+F, the PIN input's Ctrl+A, C, X and V, and N and P in `TextDiff` and `RedlineCompare` work on layouts without Latin letters. `HtmlMarkup` draws a task item with any number of inline nodes.

`DateTimeField` publishes `data-calendar` in a locale that counts in another calendar than the Gregorian one. In the testing entry, `getFieldDescription` returns the host's description before a control's own note, `chooseOption` names `chooseComboboxOption` when a long combobox does not draw the option, and `typeDate` throws in such a calendar instead of entering another year.
