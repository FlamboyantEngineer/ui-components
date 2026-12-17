---
'@flamboyantengineer/ui-components': minor
---

`Chat` gains three optional header buttons, each shown by its callback: `onOpenSettings` (AI settings, the gear glyph), `onOpenHistory` (history) and `onNewChat` (New chat). With all present the header reads, from the right, New chat, history, AI settings and search; the host's `headerActions` now come before the search instead of after it. New provider strings `chatSettings`, `chatHistory` and `chatNew`; new hooks `ui-chat__settings`, `ui-chat__history` and `ui-chat__new-chat`.
