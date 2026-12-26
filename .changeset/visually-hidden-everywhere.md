---
'@flamboyantengineer/ui-components': patch
---

Every component's visually hidden text renders through `VisuallyHidden`, so it carries the `ui-visually-hidden` hook: `Badge`, `ChatActivity`, `ChatQuestion`, `ChatToolCall`, `CodeEditor`, `CopyButton`, and `Shortcut` used React Aria's unhooked primitive.
