---
'@flamboyantengineer/ui-components': patch
---

A `Tabs` list or `SegmentedChoice` (and a segmented `BooleanField`) with a selection no longer forces a layout as it unmounts: their selection indicators skip the measuring a slide starts from when the whole list goes. The slide between tabs and segments is unchanged.
