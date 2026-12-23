---
'@flamboyantengineer/ui-components': patch
---

`SegmentedChoice`: with `iconOnly="auto"` a group that fell back to icons shows its labels again once shorter labels or a newly loaded font fit, and once there is room around a container that is only as wide as its content.

`MessageComposer`: a compact composer in a box only as wide as its content shows its labels again once the row around that box has room for them.

`CommentComposer`: an image in the text whose address does not load shows its description, as a posted comment does.

`ChatTranscript`: the first message of a conversation keeps its place when its temporary id is replaced, while `conversationId` stays the same.

`UiProvider`: another `renderMath` typesets the math already on screen again, in `Chat`, `CommentText`, `MathPreview` and `MathField`, and the math shown stays until it answers.

`RichTextEditor`, `RichMessageComposer` and `RichMessageField`: a document its dialog focuses as it opens keeps that focus instead of losing it to the page, and its slash menu, selection toolbar and block handle work at once, without focusing it again.

Reference styles: the focus ring of a settings page's heading no longer touches the Back button in a narrow view.

`CodeEditor` and `CodeBlock`: the presets read XML and CSS names, Java annotations and apostrophes by Unicode words too, with accents typed as combining marks, so no part of such a word is colored.

`createFilterMatcher` and `matchesFilterCondition` read a date text with spaces around it.

A popover, menu or select closed within half a second of the opening of the dialog around it returns focus to its own button, not to the dialog.
