---
'@flamboyantengineer/ui-components': minor
---

`Table` and `Tree` virtualize by themselves above 100 rows when virtualizing changes nothing a reader sees: a table that pins columns or rows, or wraps cells at a fixed row height, and a tree that wraps labels or renames in place keep drawing every row. A tree that virtualizes by itself measures its rows and publishes `data-measured-rows`. `virtualized={false}` keeps every row drawn; `virtualized` still forces virtualizing. A virtualized table or tree without a bounded height follows the page's scroll, so the reference tree stylesheet no longer fixes a virtualized tree at 240 pixels.
