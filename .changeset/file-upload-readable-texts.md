---
'@flamboyantengineer/ui-components': minor
---

`FileUpload` and `FileField` name accepted types as kinds a reader knows in their default description (`CSV, PDF`, `images` rather than `text/csv, application/pdf, image/*`), and a refusal of three or fewer files names them (`notes.txt is not an accepted type.`). New provider strings `fileKindFamily` and `rejectedFileNamed`.
