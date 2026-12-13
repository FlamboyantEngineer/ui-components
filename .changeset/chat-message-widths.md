---
'@flamboyantengineer/ui-components': minor
---

Chat gains `sentWidth` and `receivedWidth` (`inset` or `full`), and ChatMessage a `width` published as `data-width`: the reader's messages keep a margin at the start or take the whole width, everyone else's keep a margin at the end or take the whole width. The standard preset insets both. The assistant preset insets the reader's messages, draws replies full width and sums up its thinking (`thinkingUntil: 'content'`, `expandsActivity: false`). A running group of steps shows its running call's animated glyph in place of the spinner (`ChatSteps` `runningKind` and `animatesGlyph`).
