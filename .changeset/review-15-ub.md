---
'@flamboyantengineer/ui-components': minor
---

`CodeBlock`, `TextDiff` and `RedlineCompare` draw a text that arrives after mounting, or a long fold that opens, a few rows at a time, instead of every row once.

`ListView`, `Tree` and `Table` keep what the reader is doing when rows arriving, leaving or being filtered carry them over or under 100 rows: the text typed in a row's field, an open cell editor, a row's menu and a column's filter stay, and the collection starts or stops virtualizing once focus leaves the control.
