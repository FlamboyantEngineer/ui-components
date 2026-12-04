---
'@flamboyantengineer/ui-components': patch
---

A context menu opens as platform menus do: after the pointer with its top edge on it, sliding up until it fits the window, so a menu that fits is never cut; only a menu taller than the window scrolls. A keyboard opening without `placement` is placed the same way from the target's bottom start corner. In the reference and shadcn/ui stylesheets a menu that scrolls fades each edge its items run past.
