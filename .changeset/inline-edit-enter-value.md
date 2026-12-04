---
'@flamboyantengineer/ui-components': patch
---

`InlineEdit` saves the value it held at Enter: keys typed right after Enter no longer reach the saved value, as a key arriving before the save runs now runs the save first. While a save runs, the default text editor is busy with the provider's saving string instead of the field's "Validating".
