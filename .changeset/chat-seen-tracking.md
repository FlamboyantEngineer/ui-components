---
'@flamboyantengineer/ui-components': minor
---

Chat tracks what the reader has seen, so a host can badge the tab or dock pane that holds it and raise notifications. `Chat` takes `seen` and `onSeenChange` and moves the position on as messages and tool calls come into view while the chat shows; `useChatSeen` keeps it for the host and counts unseen messages and unseen tool calls apart, with `onUnseen` for notifications. `listUnseenChatItems`, `countUnseenChatItems`, `markChatSeen` and `markAllChatSeen` work on the plain `ChatSeen` position anywhere, and `ChatTranscript` reports the newest message in view at once through `onViewChange`.
