---
'@flamboyantengineer/ui-components': minor
---

`FileUpload`'s per-file check is renamed from `validate` to `validateFile`, so it no longer shares a name with a field's value check. `FileField` now takes every rule and report of `FileUpload`: `minSize`, `validateFile`, `multipleFileBehavior`, `acceptDirectory`, `onReject` and `onError`, and reorders its held files with the new `allowsReordering`.
