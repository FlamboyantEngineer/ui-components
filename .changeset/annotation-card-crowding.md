---
'@flamboyantengineer/ui-components': minor
---

`AnnotationMargin` and `stackAnnotationCards` take `crowding` (`'push'`, the default, `'overflow'` or `'overlap'`) in place of `allowsOverflowAbove`: with `'overlap'`, the cards before the active one that do not fit above it overlap one another, each showing its first lines, so the active card stays level with its anchor. `allowsOverflowAbove` is now `crowding="overflow"`.
