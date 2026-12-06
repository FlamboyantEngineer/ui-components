---
'@flamboyantengineer/ui-components': minor
---

`ComboboxField` is the combobox's field form, as `SelectField` is the select's: the field base's label, description, validation, dirty state, restore, undo, menu and form binding around a bare `Combobox`. Inside a `Form` it shows the form's error for its `name`, takes part in the form's validity and blocks a required empty submit with its own message. Each pick commits at once; `onChange(value)` takes no change details (the bare `Combobox` keeps them).

`Combobox` is now the bare control: `label`, `description` and `errorMessage` are removed (name it with `aria-label` or `aria-labelledby`, mark it with `isInvalid`), so are its `ui-combobox__label`, `__description` and `__error` slots; it gains `validationBehavior`. The frame part's module is `combobox-frame.tsx`.

`PeoplePicker` is a field on `ComboboxField`: it takes the field props (`label` is required, `errorMessage` is a string, `validate`, `committedValue`, `onCommit` and the rest), loses `isInvalid`, `aria-label` and `aria-labelledby` (use `labelLayout="control-only"`), and its `onChange` takes no change details. Its root is the field's (`ui-field ui-combobox-field ui-people-picker`), with the `ui-combobox` inside.
