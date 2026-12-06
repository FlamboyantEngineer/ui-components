---
'@flamboyantengineer/ui-components': patch
---

`LoadMore` with `autoLoad` loads again after a page that changed the content while the control stays within reach, so loading ahead with `scrollOffset`, or a page shorter than its scroller, no longer stops after one page. A page that adds nothing, or a failed request, still waits for the reader.
