---
'@flamboyantengineer/ui-components': minor
---

`AnnotationMargin` and `stackAnnotationCards` take `crowding` (`'push'`, the default, `'overflow'` or `'overlap'`): with `'overflow'`, cards may start above the margin's top so the active card stays level with its anchor; with `'overlap'`, the cards before the active one that do not fit above it overlap one another, each showing its first lines, so the active card stays level with its anchor.
