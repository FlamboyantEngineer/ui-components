---
'@flamboyantengineer/ui-components': minor
---

`Badge` takes `overflow` in place of `collapse`: `dot` (the default) cuts a long label and collapses the badge to a dot in very narrow room, `truncate` (was `collapse="none"`) only cuts it, and the new `wrap` wraps the label onto more lines, without a truncation tooltip or any measuring, for a status or error sentence in a narrow pane. A label badge publishes `data-overflow`. `BadgeCollapse` is now `BadgeOverflow`.
