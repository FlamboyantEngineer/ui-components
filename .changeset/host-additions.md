---
'@flamboyantengineer/ui-components': minor
---

Add three host additions: `MessageComposerTrigger.insertsReferences` inserts a trigger's chosen entry as a record reference that transcripts resolve; `DescriptionRow` takes `truncate` to keep a long value on one line with the whole value in a truncation tooltip; and `SettingsDialog`'s `onSave` may reject with `createSettingsError(section, message)` to keep the dialog open on that section with the message on its page.
