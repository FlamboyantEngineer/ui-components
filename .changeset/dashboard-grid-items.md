---
'@flamboyantengineer/ui-components': minor
---

`DashboardGrid` takes the tiles that exist apart from where they sit: with `items`, the layout only places them, so a persisted layout drops tiles the host removed and shows new tiles below the others, at their `defaultLayout` place. The tile menu's Remove reports the tiles left through the new `onItemsChange`, and is not offered with `items` but without it.
