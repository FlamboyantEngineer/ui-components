---
'@flamboyantengineer/ui-components': minor
---

Use `threadKey` to identify a discussion on a reused surface. It defaults to the thread’s DOM `id`. Comment actions stay tied to their owner when rows move, and conflicting saves and deletions are blocked. A hidden custom composer now uses a disabled fieldset to stay out of parent forms.

Persisted comment drafts coordinate pending submissions across editors sharing a storage adapter and key. Mention editing retains source text, clipboard content, caret placement and undo history. Invalid mentions stay literal, and formatted comments avoid nested links. Narrow threads scroll wide code and tables locally.

Markdown task labels keep their formatting without nested interactive content. The shared clock removes timestamps without rescanning the remaining subscriptions.
