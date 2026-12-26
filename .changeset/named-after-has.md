---
'@flamboyantengineer/ui-components': patch
---

Stop the reference and shadcn/ui stylesheets from restyling the whole page on each change under an element a `:has()` rule watches: the linked line chart's rule for a row with an inline edit named no element (`tr:has(.ui-inline-edit) > *`) and now names the row's cells. In a long document this cut the elements restyled for one new line from about 800 to about 200. `npm run check:labs` rejects such a rule.
