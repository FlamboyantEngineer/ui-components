---
'@flamboyantengineer/ui-components': patch
---

The reference stylesheet no longer draws a blue border, outline or ring around a selected or current item (rows in Outline, Tree and Navigation Rail, cards, comment threads, tags, timeline items, diagram nodes, asset tiles, carousel thumbnails, selected buttons and pagination pages). Each shows its state with a fill instead, and `npm run check:labs` rejects an accent frame on a selection state.
