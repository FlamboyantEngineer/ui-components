---
'@flamboyantengineer/ui-components': patch
---

Diffs count the comparisons they actually make, so very long texts with thousands of scattered changes diff exactly (200,000 lines with 4,000 changes) instead of turning most of the file into one change. Block comparison bounds each similarity diff by the blocks' length, so long rewritten documents whose blocks share common words compare in about a second instead of tens of seconds.
