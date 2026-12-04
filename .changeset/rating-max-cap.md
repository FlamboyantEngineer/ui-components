---
'@flamboyantengineer/ui-components': patch
---

`RatingField` and `Rating` cap `maxValue` at 10 glyphs, with a console warning in development builds. A `maxValue` of 1,000 used to draw 1,000 radios.
