---
'@flamboyantengineer/ui-components': minor
---

`CommentComposer` takes `deferMentions`: with `mentions`, it draws a plain text area (`data-deferred`) in the mention field's place until focus enters, then hands the draft and the focus to the mention field (UIC-COMMENT-COMPOSER-2.6), so a composer far from view costs a text area rather than an editor. The reference stylesheet draws the stand-in as the field at rest. A mention field focused before it heard focus now lists suggestions.
