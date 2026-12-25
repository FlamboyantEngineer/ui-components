---
'@flamboyantengineer/ui-components': minor
---

A field with an unsaved edit stays unsaved when its host shows another value over it, such as the typed text trimmed or formatted one render later, and saves what it shows as focus leaves. A record swapped under an unsaved edit is given back to `onCommit` once.

While the check of a `Wizard` step runs, a `FileUpload` or `FileField` in the step keeps its place with its buttons disabled, and a file chosen just before Next arrives once the check has answered.
