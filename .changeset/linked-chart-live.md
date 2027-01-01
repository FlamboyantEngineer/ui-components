---
'@flamboyantengineer/ui-components': minor
---

LinkedLineChart: `liveSpan` follows the newest sample of streaming channels with a Live toggle in the header (`ui-linked-line-chart__live-toggle`). A pan or zoom away holds the view, which slides forward as the stream drops old samples; returning to the newest sample or pressing Live follows again at the reader's zoom. `appendLinkedSamples` appends to a channel's samples and keeps the last samples or span.
