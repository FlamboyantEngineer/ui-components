---
'@flamboyantengineer/ui-components': minor
---

`usePersistentState` takes `isEmpty`: a value it calls empty is removed from the storage adapter (`removeItem`) instead of written. `MessageComposer` and `CommentComposer` use it, so a sent or cleared draft leaves storage rather than staying there as an empty value.
