---
'@flamboyantengineer/ui-components': patch
---

`RatingField` holds the pick a given value selects (`2.3` as `2`, above the maximum as the maximum), so validation, dirty state, callbacks and the submitted form value match the glyphs; a controlled value off the picks moves onto them through `onChange`. A decimal `NumberField` warns once in development of a `minValue`, `maxValue` or `step` that is not a decimal string, which it ignores.
