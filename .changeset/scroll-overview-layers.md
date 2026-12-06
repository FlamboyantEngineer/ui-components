---
'@flamboyantengineer/ui-components': minor
---

Scroll overview markers have one prop: `ScrollRegion` drops `overview` (pass one layer in `overviewLayers`), and `ScrollOverview` replaces `markers` and `layers` with `overviewLayers`. `ScrollOverview` measures element markers in the container's layout pixels under a scaled ancestor. A `ScrollRegion` publishes edge distances up to 64 pixels, so it no longer renders on every scrolled pixel far from its edges.
