---
'@flamboyantengineer/ui-components': patch
---

LineChart's legend highlight reorders its points without naming them again. Chart values keep one ref callback each under StrictMode, so hovering re-renders only the values it changes. Arrow keys held with Alt, Control or Meta on a chart value are left to the browser. CalendarHeatmap lists only level 0 when every value sits at the lower bound. CalendarView puts a bar covering the focused day in the Tab sequence wherever it starts, and an Escape-cancelled drag released over its event does not open it.
