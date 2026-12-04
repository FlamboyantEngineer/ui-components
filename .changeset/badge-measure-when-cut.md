---
'@flamboyantengineer/ui-components': patch
---

A label `Badge` whose label fits no longer measures itself: it renders once, reads no layout and measures no text, and one shared observer watches every badge's label. It measures for collapsing to a dot only once its label is cut. Mounting a label badge costs about a third of what it did.
