---
'@flamboyantengineer/ui-components': minor
---

With `showRestoreButton`, a dirty field draws its restore button inside its control slot, after the control, instead of beside it, and the reference and shadcn/ui stylesheets lay it inside the end of the control's frame, before the control's own end buttons: a field keeps its width whether it is clean or dirty, and a clean field keeps no empty place for the button. A select holds it in its trigger's frame, a date-time field in its group before the calendar or time step buttons, and a text field with adornments in its group before the end adornment. `FieldRestorePlace` renders the field's restore button inside a custom control's own frame. The button never takes the props a control gives its own buttons.
