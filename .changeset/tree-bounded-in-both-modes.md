---
'@flamboyantengineer/ui-components': patch
---

The reference stylesheet bounds every `Tree` to the height of its container, drawn in full or virtualized, as it does the list view and the card grid. A tree in a panel of a fixed height now scrolls in that panel whatever its length, instead of spilling out of it up to 100 rows and scrolling by itself only above them. A heading or a toolbar that should stay in view goes outside the box the tree fills.
