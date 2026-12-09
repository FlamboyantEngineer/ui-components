---
'@flamboyantengineer/ui-components': patch
---

`DiagramCanvas` pans and zooms without rendering its edges, nodes, minimap nodes or palette again, so each step costs the same on a large diagram as on a small one, and a Shift-drag marquee selects with the rectangle of the last pointer move even when the release arrives before that move has been drawn.
