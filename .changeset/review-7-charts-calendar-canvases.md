---
'@flamboyantengineer/ui-components': patch
---

Charts, calendar and canvases (review 7, slice E):

- SvgMarkup: an animation in the root whose only links the policy drops now follows the root's rules, so it cannot move or hide the drawing; checking an attribute value takes linear time, so one long value no longer stalls the page.
- Time scales: a narrow axis always gets ticks: when no unit fits between one and `count` ticks, the coarsest unit with any is thinned, for calendar and clock ticks alike.
- CalendarView draws again only the days and events that changed: an arrow key, a parent render or one replaced event no longer redraws the whole period.
- Timeline: a replaced item renders only itself and the row labels it changes.
- DiagramCanvas: a controlled selection no longer redraws every layer on each pan step, and each edge renders on its own, so selecting or moving one node draws only the edges it touches.
