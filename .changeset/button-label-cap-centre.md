---
'@flamboyantengineer/ui-components': patch
---

The reference stylesheet centres a one-line button label on its capitals (`text-box: trim-both cap alphabetic`) instead of the font's ascent and descent, which sat the text up to a pixel high in the small sizes. Descenders are not clipped and the button's size is unchanged.
