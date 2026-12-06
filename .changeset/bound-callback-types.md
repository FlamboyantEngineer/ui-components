---
'@flamboyantengineer/ui-components': patch
---

Callbacks that hooks and stores return already bound (for example `useFieldState().restore`, `createDialogController().subscribe` and the pdf search actions) are typed as function properties, so passing them on unbound type-checks without warnings.
