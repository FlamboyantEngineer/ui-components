---
'@flamboyantengineer/ui-components': minor
---

`HtmlMarkup` shows the task lists the rich text editor writes: the default policy keeps `data-type` and `data-checked` with the editor's values only (a policy attribute entry `name=value` keeps an attribute only with that value), and a task item draws a read-only `Checkbox` named by its first paragraph (`ui-html-markup__task`). `HtmlMarkup` gains `images` (`show` or `link`, as on `Markdown`): `link` loads nothing and shows each image as a link to its source (`ui-html-markup__image-link`). `MarkdownImagePolicy` is renamed `MarkupImagePolicy`, shared by both.
