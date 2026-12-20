---
'@flamboyantengineer/ui-components': minor
---

Add images to comments. `createCommentImages({ upload, resolve, choose, accept, maxBytes })` from `comment-composer/rich` gives `CommentComposer`, `CommentThread`, `CommentThreadReply` and `CommentText` an `images` option: images pasted, dropped or added from the composer's image button are uploaded through the host and written into the text as `![alt|size](source)`, on their own line (several in a row) or inside a sentence, with `small`, `medium` and `full` sizes and a description from each image's menu. Comments draw the images their host resolves and open them in a viewer. `serializeCommentImage` and `parseCommentImages` let agents and hosts write and read the same tokens.
