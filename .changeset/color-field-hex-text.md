---
'@flamboyantengineer/ui-components': patch
---

`ColorField`: the picker's hex input reads its whole text, so `rgb(1, 2, 3)`, `hsl()` and CSS color names set that color instead of being filtered into another one, and text that is no color keeps the color and shows the field's message. Typed colors also read in any case, with the space syntax (`rgb(1 2 3 / 50%)`) and by name in the closed field.
