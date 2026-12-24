---
'@flamboyantengineer/ui-components': minor
---

A read-only or disabled `PropertyPanel`, `Fieldset` or `Form` now locks every control inside it. `TransferList`, `TagGroup`, `FilterBar`, `ConditionBuilder`, `FileUpload`, `StepListEditor`, `InlineTextField`, `CharacterGrid`, `MessageComposer`, `RichMessageComposer` and `CommentComposer` used to take edits there. `TransferList`, `TagGroup`, `FilterBar` and `ConditionBuilder` take `isReadOnly`; `isReadOnly={false}` keeps one that only changes what is shown usable in a read-only container. A host's own `<fieldset disabled>` stays unsupported, and the README says what to use instead.

Fields call `onCommit` only with a value the reader made: a controlled value that arrives late and differs from the edit, such as the next record's after a refused edit, is taken as committed instead. A value that arrives without an edit, such as a record that has loaded, no longer marks the field as changed. A host that sets a value of its own and wants it shown as unsaved controls `committedValue`. `PinInput` follows the same rule for `onComplete`.

`NumberField` gives its keys one meaning in every variant: Home and End move the caret instead of setting `minValue` and `maxValue`, Page Up and Page Down step nothing, and an arrow with Ctrl or Command, or with Shift or Alt and no step for it, does nothing. Slider thumbs keep their keys.

`TextField`, `MaskedTextField`, `NumberField`, `BooleanField`, `SelectField` and `DateTimeField` do not render again while their props are unchanged. Keep `onChange` and `validate` stable to type in a long controlled form without rendering every field.

`FilterBar` downloads its condition editor when a pointer or focus reaches the bar, and `FilterBar`, `ConditionBuilder`, `TimeZoneField` and `PivotTable` no longer carry the tree select.

`Combobox` keeps naming a value that came from outside once a search no longer lists its option.

`Wizard` makes a step's fields read-only while its check runs. `MaskedTextField` keeps a letter whose uppercase form is longer than one letter (`ß`) as typed. `CascaderOption` no longer has `tooltip`, which was never shown.
