---
'@flamboyantengineer/ui-components': minor
---

A field with an unsaved edit stays unsaved when its host shows another value over it, such as the typed text trimmed or formatted one render later, and saves what it shows as focus leaves. A record swapped under an unsaved edit is given back to `onCommit` once.

While the check of a `Wizard` step runs, a `FileUpload` or `FileField` in the step keeps its place with its buttons disabled, and a file chosen just before Next arrives once the check has answered.

`RelativeDateField`, `PeriodField`, `TimeZoneField`, `ComboboxField`, `PeoplePicker`, `CascaderField`, `ChoiceGroup`, `SegmentedChoice`, `RatingField`, `ColorField`, `PinInput` and `FileField` no longer render when only another field of the form changes. An option list or value changed in place is not noticed; give a new one.

A required `Switch` and a required `CodeEditor` publish `data-required` on their roots.

A required question of a `Questionnaire` carries `aria-required` on its radio group or input, so a screen reader announces it before Next refuses it.

`Questionnaire`, `FormLayoutDesigner` and the results of a `SearchPane` that cannot be replaced publish `data-readonly`, as every other component does, where they published `data-read-only`. A stylesheet that reads the old name needs the new one.

`FormLayoutDesigner` and `Questionnaire` follow a disabled or read-only container around them, as the other composites do: they publish its state and refuse every edit, and a questionnaire there never submits. `isReadOnly={false}` keeps one usable in a read-only container.

A cell of a `Table` that holds a number is edited in the reader's locale: `1,5` typed in German or French is a number, as are digits of the reader's script, and the editor starts with the number written that way. A column with `parseValue` still gets the plain text.

A plain `NumberField` that shows its number in Arabic, Persian, Bengali, Devanagari or Burmese digits takes the Latin digits of a number pad typed into it.

The search of a `TimeZoneField` finds a zone by its identifier as stored (`America/New_York`), by today's name of a renamed zone (`Kolkata`, `Kyiv`, `Ho Chi Minh`) and by an offset typed plainly (`+5:45`, `UTC-3:30`) in every language. An option of a `SelectField` takes `keywords`: texts its filter finds it by that are not shown.
