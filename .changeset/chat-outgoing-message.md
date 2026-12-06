---
'@flamboyantengineer/ui-components': minor
---

Chat sends every message in one shape, `ChatOutgoingMessage` (`{ text, tokens?, replyTo? }`): `Chat`'s `onSend` and `onSendNow` and the controller's `send` and `sendNow` take it, and a reply written while a reply runs is queued with its quote. `onReply` is gone: `allowsReply` offers Reply, and the reply arrives through `onSend` with `replyTo`. `Chat` takes `customEmoji`, `recentEmoji`, `onRecentEmojiChange` and `loadEmoji` for its reactions and React command.

The chat controller holds the queue while a finished reply waits for an approval or a question, cancels calls left running once a sent message supersedes their reply, finds its reply by id when the host adds messages after it, and searches a conversation without folding unchanged messages again.
