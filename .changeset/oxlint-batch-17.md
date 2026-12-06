---
'@flamboyantengineer/ui-components': patch
---

Check values instead of asserting their types: stored composer messages and tokens, form data handed to file uploads and rich text fields, sanitized math, message arguments and select keys are checked before use. Every type assertion left in library code states the invariant it relies on.
