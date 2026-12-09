---
'@flamboyantengineer/ui-components': patch
---

Field core fixes: comparing two texts in a field no longer copies them (a key in a 1 MB text field drops from about 29 ms to 5 ms in jsdom); the undo history keeps at most 2,000,000 characters of text values; a `NumberField` whose text is typed back to what it showed keeps its precise value; Enter in an `ExpressionField` submits its form.
