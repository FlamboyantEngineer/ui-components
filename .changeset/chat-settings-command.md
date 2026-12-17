---
'@flamboyantengineer/ui-components': minor
---

Composer commands take `onRun`, which runs the command when the reader picks it (from the `/` list or the "+" menu) instead of inserting a pill. Chat adds a built-in `/settings` command, which calls `onOpenSettings` like the header's AI settings button (new string `chatSettingsCommand`). The `assistant` preset hides the header's participant avatars (`showHeaderIdentity` defaults to `false`).
