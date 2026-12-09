---
'@flamboyantengineer/ui-components': minor
---

Chat controller: `send` and `sendNow` take `{ allowsEmpty }` (`ChatSendOptions`), and `props.onSend`/`props.onSendNow` send the blank message the composer lets through with `allowsEmptySubmit`, instead of dropping it. Chat's status line reads the latest streaming reply, so a message added after it no longer hides the line.
