---
'@flamboyantengineer/ui-components': patch
---

`FloatingToolbar` follows its target as the page or the target's scroller scrolls, the window resizes or the trigger changes size, and hides while the target is scrolled out of view unless focus is in it. `targetKey` is now needed only for moves of other kinds, such as a layout or a zoom.
