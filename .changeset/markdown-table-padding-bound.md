---
'@flamboyantengineer/ui-components': patch
---

Markdown bounds the empty cells a table pads ragged rows with: one parse pads at most as many cells as its source has characters (at least 10,000), and a row past that allowance ends the table. A few kilobytes of ragged rows under a wide header no longer become hundreds of thousands of cells.
