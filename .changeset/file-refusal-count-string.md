---
'@flamboyantengineer/ui-components': patch
---

`FileUpload` and `FileField` always count files refused for going over the file limit with the provider string `rejectedFileCount`, also when three or fewer files were refused, so a host's override of that string applies again; `rejectedFileNamed` names files only for the `type`, `size`, `small` and `unchecked` reasons.
