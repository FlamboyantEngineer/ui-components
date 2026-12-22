---
'@flamboyantengineer/ui-components': minor
---

A press inside a popover, dialog or menu opened from a diagram node or a `useCanvasViewport` drawing stays with that overlay: text there can be selected, fields take focus, and no node moves and nothing pans. The same holds for every other drag surface of the library.

`SvgMarkup` bounds what a drawing's references draw: markup whose nested `use`, `mask`, `pattern`, `clipPath`, `marker` or `filter` references would paint more than 10,000 extra elements, or that draws itself, loses those references instead of freezing the page.

`Timeline` and `CalendarHeatmap` no longer freeze the page over a placeholder date. A timeline without a `range` spans at most 2,000 units of its scale, and a heatmap takes at most twenty years from its days, both where most of the data is. A given `range`, or a heatmap's `start` and `end` together, draw as given.

The reference stylesheet tells states apart in forced colors (Windows high contrast): switches, chosen segments, days, tags and pressed buttons take the system selection colors, progress bars, meters and sliders outline their track and fill it, and data colors keep their own.

Charts: in a zoomed or scaled page the linked and event charts pan, select, zoom and open their menu at the x under the pointer. In right-to-left reading axis labels keep their side of the axis, minus signs lead, and a corner legend stays in the corner chosen for the data: `start` is the left of a plot and `end` its right.
