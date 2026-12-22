---
'@flamboyantengineer/ui-components': minor
---

A press inside a popover, dialog or menu opened from a diagram node or a `useCanvasViewport` drawing stays with that overlay: text there can be selected, fields take focus, and no node moves and nothing pans. The same holds for every other drag surface of the library.

`SvgMarkup` bounds what a drawing's references draw: markup whose nested `use`, `mask`, `pattern`, `clipPath`, `marker` or `filter` references would paint more than 10,000 extra elements, or that draws itself, loses those references instead of freezing the page.
