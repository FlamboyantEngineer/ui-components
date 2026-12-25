---
'@flamboyantengineer/ui-components': minor
---

Expand all in a `Tree` with `refreshOnExpand` no longer asks for the children of every branch at once. A branch expanded by hand is refreshed as before.

Tab in a `Combobox` whose open list has a `listHeader`, or a failed next page with Retry, goes to those controls, and Tab from the last of them returns to the input. The next Tab picks the highlighted option and leaves the field, as before.

Screen readers hear where an item went when Alt with an arrow key moves a `Tree` row, a `Table` row or column, a `Board` card or column, a tab or a rule of `ConditionBuilder`, once the owner has taken the move. The new provider strings `itemMoved` and `itemMovedInto` word it.

Two fingers zoom and pan a `DiagramCanvas` and a `StateMachineView` on a touch screen, and zoom the page over a linked, measurement or event chart.

A held Delete or Backspace removes one node of a `DiagramCanvas` or `FormLayoutDesigner`, or one tab, instead of every neighbour focus goes on to. In the canvas and the designer those keys with Alt, Control or Command are left to the browser.

Escape during a pointer drag gives the drag up and leaves a dialog around it open, now also for the nodes, connections, marquee and pan of a `DiagramCanvas`, a chart's zoom interval, pan and marks, a `Carousel`'s and a toast's swipe, a table's column resizer and a `SplitView` or `ResizeHandle` separator. A press that has not moved leaves Escape to the page.

`SearchPane`, `FindBar`, `FloatingToolbar`, `SelectionToolbar` and `ToastRegion` pass `aria-describedby` and `aria-details` on to their landmark or toolbar, and `ToolbarRow` puts them on its toolbar instead of the box around it.

The wheel over an overlay scrollbar's thumb scrolls the page once the viewport is within the last pixel of its range, as a wheel over the content does.

On a touch screen the reference and shadcn/ui stylesheets give their smallest controls a press area of 24 by 24 pixels: carousel dots, tag remove buttons, combobox buttons, number and date steps, message actions, message reference buttons, half stars, calendar event edges and grid size cells. With a mouse nothing changes.

In the dark shadcn/ui stylesheet a selected tag is filled more strongly, and a segmented choice's frame takes a field's wash, so the chosen segment is the lighter one on every ground. The completion list writes its kind tags in the text color in both stylesheets.
