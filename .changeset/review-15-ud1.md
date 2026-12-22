---
'@flamboyantengineer/ui-components': patch
---

A screen that leaves the page while one of its buttons is still changing color is freed: an element removed during its CSS transitions no longer keeps the whole removed screen in memory.
