---
'@flamboyantengineer/ui-components': minor
---

`CommentComposer` takes `onSubmitError`, which hears a submit that throws or rejects while the draft stays; without it the error is rethrown, as `MessageComposer` and `Chat` do. `CommentThread` forwards it as `onReplyError`. A stored comment draft is written once typing pauses and when focus leaves the composer, not on every key.
