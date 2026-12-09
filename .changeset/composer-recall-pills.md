---
'@flamboyantengineer/ui-components': minor
---

`RichMessageComposer` `history` and `useChatController`'s `props.history` now hold messages (`{ text, tokens }`) instead of strings, so recalling an earlier prompt brings back its mention, command and reference pills and sends them as tokens again. The plain `MessageComposer` keeps `history` as strings.
