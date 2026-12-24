---
'@flamboyantengineer/ui-components': patch
---

`Combobox` and `PeoplePicker`, which is built on it: a multiple combobox keeps the text being typed when its host builds the list of chosen ids again on a render, a new `renderOption` or `highlightMatches` draws the listed options again, and a long list opens and scrolls without drawing its rows several times over.

`SelectField`: a list at its `maxValues`, a remote list and an open filtered list no longer do their work again on renders that change none of them, and with `mode="native"`, or in the composed `Select`, a required control that is read-only and empty no longer blocks its form.

`NumberField`: ranges and sliders read typed text as the plain field does (`0.25` in French, `1.5` refused in German). Fields with units or a radix step onto the next grid value, disable a step button that has nothing left, and keep a value unrounded when a typed character is deleted again; Enter in them and in exact decimal fields submits the form. A range submits its own value while an end is being typed. A number the browser fills in is taken. Exact decimals longer than 308 digits are written out instead of as `∞`.

`Field`: a press on the label of a date, slider, rating, choice, calendar or rich text field focuses its control.

`Fieldset`: a menu button in a disabled fieldset no longer opens with the mouse.

`Checkbox`, `Switch` and `ChoiceGroup`: a required control that is read-only and empty no longer blocks its form, and a required multiple choice group follows the field's validation behavior.

`Form`: warns in development about a control named `reset`, which breaks the reset handling of the form's controls.

`CascaderField`: Left from a deeper level returns to the chosen branch of a long level, which is also shown beside its options, and each branch is virtualized by its own length.

`TimeZoneField`: keeps offering the zone it shows, and orders historical offsets to the second.

`PinInput`: commits the whole code when the host renders before it applies the last character.

`TagsInput`: keeps the caret in place where a typed comma ends no tag.

`PropertyPanel`: the search of a panel inside a read-only panel can be typed in.

`SegmentedBar`: an animated bar finishes when something inside it animates without end.

`CharacterGrid`: a render of its host draws no cell again.
