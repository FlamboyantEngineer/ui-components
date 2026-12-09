---
'@flamboyantengineer/ui-components': patch
---

MiniApp no longer fails with `navigation` when the host only moves its frame in the page (a keyed list that reorders): the browser reloads the frame's document, and the session starts over on a new channel and calls `onReady` again.
