---
'@flamboyantengineer/ui-components': minor
---

`CommentThread` adds `onResolvedChangeError` and `CommentThreadReply` adds `onDeleteError` (for Delete without a confirmation). A throw or a rejected promise from `onResolvedChange` or `onDelete` goes to them, and is rethrown without them, instead of being swallowed.
