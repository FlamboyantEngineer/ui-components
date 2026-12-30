---
'@flamboyantengineer/ui-components': minor
---

Mark where an assistant's host condenses a chat: the `compaction` part and stream event, drawn by the new `ChatCompaction` line (the busy indicator while it runs, then its glyph and the tokens it saved), and the `usage` stream event. `useChatController` keeps `contextUsage`, tells the host when to condense with `needsCompaction()` (at `compactsAt` of the model's window, 0.8 by default) and follows `isCompacting`.
