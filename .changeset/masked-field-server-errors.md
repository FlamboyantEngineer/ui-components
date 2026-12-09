---
'@flamboyantengineer/ui-components': patch
---

MaskedTextField shows the errors its form gives its `name` (`validationErrors`) with the default `formValue="raw"` too; the raw value now submits through a hidden input inside the field.
