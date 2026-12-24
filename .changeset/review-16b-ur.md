---
'@flamboyantengineer/ui-components': patch
---

Rows that move the items that do not fit into a menu (Overflow List, Tabs, Breadcrumb, Action Row, Toolbar Row and `useOverflowItems`) show every item that fits once a stylesheet or a font arrives after they mount, or once their text size or density changes. The widths they keep for hidden items are discarded when a shown item changes its own size or fonts finish loading. A resize or a selection still mounts only the items that come back.
