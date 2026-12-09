---
'@flamboyantengineer/ui-components': minor
---

Attachment's Download link for a file on another origin, which browsers follow instead of downloading, now opens in a new tab (marked as Link marks one) so it no longer replaces the application; same-origin, `blob:` and `data:` files still download. `Attachment` and `AttachmentList` add `onDownload`, which makes Download a button for a host that fetches and saves the file itself.
