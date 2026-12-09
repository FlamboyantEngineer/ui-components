---
'@flamboyantengineer/ui-components': minor
---

Timeline charts of more than 100 visible rows draw their rows in chunks of 50: the chunks near the view draw, and each other chunk stands in, in the row list and the body, as a `ui-timeline__window` as tall as its rows, holding the row names or item labels as text.
