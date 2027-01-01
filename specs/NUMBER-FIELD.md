# Number Field

`NumberField` edits ordinary `number | null` values by default, or exact `string | null` decimals with `valueType="decimal"` (UIC-NUMBER-FIELD-9 through 11). Both modes share one lab and styling contract. Ordinary mode is a [field](FIELD.md) for a number, built on React Aria's `NumberField`. It parses and formats the number for the locale with `Intl.NumberFormat` options (decimals, grouping, currency, percent, units), steps it with buttons and the arrow keys, and reports a value outside its range or off its step. It takes the field's props (`FieldInputProps<number | null>`): an empty field holds `null`, never zero. What a number means (units, currencies, derived values) is the caller's: the field edits a plain number. Literal affixes sit inside its frame as adornments, Shift and Alt step by larger and smaller amounts, and a scrub handle steps the value by dragging. With `display="slider"` the number is picked along a track instead (UIC-NUMBER-FIELD-5), and with `range` the field holds a start and an end, typed into two inputs or picked with two thumbs (UIC-NUMBER-FIELD-8).

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-NUMBER-FIELD-1 - Contract

### UIC-NUMBER-FIELD-1.1 - Field control

`NumberField` shall render a `Field` around a number field element, built with `useFieldControl`, and take the field's props, its own range, step, format and commit props and `placeholder`. Its root element is the field's root, which carries `ui-number-field` beside `ui-field`. Its props are `NumberFieldProps`, the union of its three modes told apart by `range` and `display`: `NumberEntryFieldProps` (a number input), `NumberSliderFieldProps` (`display="slider"`) and `NumberRangeFieldProps` (`range`); `ComponentProps<typeof NumberField>` is that union, so a wrapper typed with it forwards any mode, while each mode keeps its own value and callback types. The value is a number or `null` while empty; a field given no value, committed value or default starts empty, and Clear empties it. A non-finite number (`NaN`, `Infinity` or `-Infinity`, given as `value`, `defaultValue` or `committedValue`) reads as no value in every radix: the input shows it empty, the field is empty (no `data-filled`; a required field reports the missing value and blocks), the range and step checks pass over it, and the form submits nothing for it. The field reports no change of its own for it. With `name`, a number input submits the field's own value through a hidden input, the number's text, and an empty string while the field is empty, in every format: an empty percent field never submits `0`; the visible input has no name.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/number-field/number-field.test.tsx`, `src/components/number-field/number-field-props.test.tsx`

### UIC-NUMBER-FIELD-1.2 - Locale formatting and parsing

`NumberField` shall show its value formatted with `formatOptions` in the `UiProvider` locale ([PROVIDER.md](PROVIDER.md)), and parse typed and pasted text in that locale, so `1.234,5` is a number in German. It shows every fraction digit the value has (`1.23456`, `0.0000001`, `12.345%` for `0.12345` as a percent, `$19.999`), so the reader sees the number the field keeps, unless `formatOptions` limits the digits itself (`maximumFractionDigits`, `maximumSignificantDigits`, `roundingIncrement` or compact notation): then the value shows as those options round it and keeps its own digits (UIC-NUMBER-FIELD-2.1). This holds for the plain input, the unit and range inputs, the slider's output and thumb labels and the bounds in its messages. Where the locale's decimal sign is not the dot and the dot does not group thousands either (French, Norwegian, Russian), a dot typed or pasted into the input is written as the locale's decimal sign where it was typed, with the caret after it, so `0.25` from a numeric keypad reads as `0,25`, as the decimal and unit variants and the inputs of a range or slider read it. A character an exact decimal field reads as a minus (UIC-NUMBER-FIELD-9.3), such as an en dash or a full-width hyphen-minus, is written into the plain field, in each of its formats, and into the inputs of a range or slider as the hyphen where it is typed, pasted, dropped or filled in, with the caret after it and in the same undo step, so `–5` is minus five in every locale; the minus the field's own format writes (`−` in Swedish) stays as it is. The hyphen's rules then hold for it: where the field refuses a hyphen (after the digits as in `5–7`, as a second sign, or in a field whose `minValue` is zero or more), it refuses the dash. Text an input method composes stays as composed until the composition ends, when its signs, the dot included, are rewritten; a value that text already gave is reported then, also when the composition is cancelled. A percent typed or pasted without its leading zero gets one as it is typed (`.5` becomes `0.5`, which is 0.5%), and an exponent pasted into a percent is written out (`1e3` is 1,000%), in the range inputs too. Where the locale names its digits (`ar-SA-u-nu-latn`, `hi-IN-u-nu-deva`), a decimal digit of any other script is written as one of those as it is entered, so the keys of an Arabic phone and of a Latin number pad both work. In any other locale a digit of another script takes the numbering system of the digits that stay in the input, so a Latin `5` typed behind `١٢` gives `١٢٥`, and one typed over the whole number stays as typed; in a text entered at once, the first digit's system counts. In a locale with its own digits (Arabic, Persian, Urdu) the dot is rewritten only in text of those digits: text typed with Latin digits is read in the locale's Latin numbering system, where the dot is the decimal sign (`1234.5` in `ar-EG` is 1234.5, never 12345) or groups thousands as in German (Pashto). The signs are those the field's own format writes, which can differ from the locale's plain numbers: Swiss French writes money with a dot (`1.50 CHF`) and other numbers with a comma, and Austrian German groups money with a dot. Digits of every script and the full-width stop and comma (`１．５`, from an East Asian input method) are read as their ASCII forms. Digits grouped as no locale writes them are refused rather than read as another number, in every variant (plain, `valueType="decimal"`, `units` and the inputs of a range or slider): when the locale's grouping sign appears in the whole part, its last group must hold three digits, the groups before it two or three (`12,34,567` in Indian English) and the first one to three, so `1.5` and `12.50` in German, Spanish, Italian or Brazilian Portuguese, or `1,5` in English, never become 15 or 1250. Only the digits and the signs between them are read for this, so a dot in a currency or unit symbol (`B/.` for the balboa, `රු.` in Sinhala) is never taken for the decimal sign and the field's own formatted text is never refused. A grouping sign or a second decimal sign followed by more digits after the decimal sign is refused the same way, so a number written in the other convention (`1,234.5` in German, `1.234,5` or `0.5,5` in English) is never read a thousand times too small. A grouping sign right before the first digit is refused too, so `,5` in English or `.5` in German never becomes 5. Where the locale groups with an apostrophe, `'` and `’` both group; digits are counted in the locale's own numbering system (`一,二三四` with `-u-nu-hanidec`). A paste is read by the same rules: refused text is never committed, and a readable one clears an earlier refusal. When the provider's locale changes, the shown text is written again in the new locale. Refused text stays in the input when typing ends (Enter, Tab, blur), the value keeps what it was, and the field reports an error that blocks the form, the provider string `numberUnreadable` (`Enter a number.`) in the plain field and the range and slider inputs, and the variant's own unreadable message in the others, until the text is edited or the value is replaced from elsewhere. It refuses characters that cannot belong to a number in that format; text that does not parse goes back to the formatted value on commit, and emptied text gives `null`. The control is a text input (`ui-number-field__input`) with a numeric input mode, never a native number input, and `placeholder` shows while it is empty.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/shown-digits.ts`, `src/components/number-field/typed-text.tsx`, `src/components/number-field/typed-signs.ts`, `src/utils/locale-digits.ts`, `src/components/number-field/locale-signs.ts`, `src/components/number-field/percent-text.ts`, `src/components/number-field/number-grouping.ts`, `src/components/number-field/refused-grouping.tsx`, `src/core/strings/field.ts`
Verification: `src/utils/locale-digits.test.ts`, `src/components/number-field/number-field.test.tsx`, `src/components/number-field/number-field-precision.test.tsx`, `src/components/number-field/number-field-locales.test.tsx`, `src/components/number-field/typed-signs.test.tsx`, `src/components/number-field/percent-text.test.tsx`, `src/components/number-field/number-grouping.test.ts`, `src/components/number-field/number-range.test.tsx`, `e2e/number-field.spec.ts`, `e2e/number-field-signs.spec.ts`

### UIC-NUMBER-FIELD-1.3 - Steppers

With `showStepper`, `NumberField` shall draw a decrement and an increment button (`ui-number-field__decrement` with the `minus` glyph and `ui-number-field__increment` with the `plus` glyph) around the input, inside a group (`ui-number-field__group`). They are named from the field label (`Decrease <label>`, `Increase <label>`), stay out of the tab order, keep focus in the input when pressed with a pointer, and are disabled when the value cannot move further. Arrow Up and Arrow Down step the value from the keyboard, by `step` (1 by default), and so does the wheel over the focused input. In every variant with an input (plain, `stepValues`, `units`, `radix`, `valueType="decimal"` and the inputs of a range or slider) those two keys are the only ones that step: Home and End move the caret, Page Up and Page Down stay the page's, and an arrow with Ctrl or Command does nothing in the field. The thumbs of a slider keep the keys of UIC-NUMBER-FIELD-5. A step below 0.000001 steps exactly too, one step a press (a held button does not repeat it). `showStepper` publishes `data-show-stepper` on the root. Without it, the default, the field is the input alone; the keys still step.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/base-ten-control.tsx`, `src/components/number-field/fine-steps.tsx`, `src/components/number-field/number-field-parts.tsx`, `src/components/number-field/number-endpoints.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-field.test.tsx`, `src/components/number-field/number-field-keys.test.tsx`, `src/components/number-field/number-field-precision.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-1.4 - Accessibility

The input shall be named by the field label, described by the field's description, decoration and message, and carry `aria-required` while required and `aria-invalid` with `aria-errormessage` while invalid. A read-only field keeps its value readable and refuses edits and steps; a disabled one is natively disabled.

Implementation: `src/components/number-field/number-field.tsx`
Verification: `src/components/number-field/number-field.test.tsx`

### UIC-NUMBER-FIELD-1.5 - Hooks and caller attributes

`NumberField` shall carry the hooks below on top of the field's, append the caller's `className` to its root and forward caller `data-*` attributes to it. A caller `id` goes on the root, and the input's id derives from it (`<id>-control`).

Implementation: `src/components/number-field/number-field.tsx`
Verification: `src/components/number-field/number-field.test.tsx`

## UIC-NUMBER-FIELD-2 - Value and validation

### UIC-NUMBER-FIELD-2.1 - Commit

`NumberField` shall keep the text being typed apart from its value: the text becomes the value, through `onChange`, when the input loses focus (Tab reads it just before focus moves), when Enter is pressed (Control+Enter or Command+Enter reads it before a dialog's primary action runs, UIC-DIALOG-6.1) and on each step, and commits, through `onCommit`, on Enter, on each step and when focus leaves the field (UIC-FIELD-1.11), so Tab from typed text reaches the restore button. Intermediate text such as `-` or `1.` never becomes a value. Negative zero is zero: `-0` typed becomes the value 0 and shows as `0` when typing ends, in every variant. Enter keeps the browser's default in every variant, so a form around the field submits with the number just taken. A number the browser fills in while the input has no focus (autofill) becomes the value and commits at once. A value set from outside the input (a controlled value, restore, undo or a menu action) replaces the text, valid or not, and clears the text's issue, even when the new value is formatted like the last one (1.23451 and 1.23452 both shown as `1.235`), while a render with the same value keeps what is being typed; it does so without being clamped or snapped during render, so the displayed number remains the value being validated. A snapping commit on blur or Enter also corrects an unchanged external value. When typing ends (Enter, Tab, blur) or a step is taken, the input shows the value the field holds once its host has answered, in every variant (decimal, a nondecimal base, `units`): a controlled value the host keeps or clamps replaces the typed or stepped text, so the input, `aria-valuenow` and the form value always read the same number. Text that equals the text the input showed for the value (when the visit began or the value last changed) stands for the value itself, in every variant, however the reader got back to it (a character typed and deleted, the shown digits retyped, the same text pasted): focus, Enter, Tab and blur never read unedited text back as a change, so a value more precise than its display (1.23456 shown as `1.235` with `maximumFractionDigits: 3`, `0.12345` shown as `12%`) keeps its precision in the value, the form value, `onChange` and `onCommit` when a reader only passes through the field, also with `commitBehavior="validate"`; only a snapping commit changes it (UIC-NUMBER-FIELD-2.2). A step and edited text are read as usual.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/base-ten-control.tsx`, `src/components/number-field/text-number-control.tsx`, `src/components/number-field/filled-text.ts`
Verification: `src/components/number-field/number-field.test.tsx`, `src/components/number-field/number-field-form.test.tsx`, `src/components/number-field/filled-text.test.tsx`, `src/components/number-field/number-field-precision.test.tsx`, `src/components/number-field/number-field-locales.test.tsx`, `src/components/number-field/number-radix.test.tsx`, `src/components/number-field/number-field-units.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-2.2 - Range and step

`minValue`, `maxValue` and `step` shall bound the value. `commitBehavior` (`NumberFieldCommitBehavior`) chooses what a commit does: by default (`snap`) a committed value is clamped into the range and snapped to the nearest step; a value already on the step grid, however large (up to the safe integers), stays exactly itself. With `commitBehavior="validate"` it is kept as typed, and the field reports a value below the minimum, above the maximum or off the step (counted from the minimum, or from zero) as an error with the provider strings `rangeUnderflow`, `rangeOverflow` and `stepMismatch`, given the bound formatted like the value. Any value outside the rules, a controlled one included, reports the same way, before the caller's `validate`. A value is on the step exactly when snapping would leave it as it is, so a decimal on the grid is valid however large it is (`113620.68` in steps of `0.01`). Snapping uses the minimum as its origin (zero without a minimum), keeps the result on a valid step at an off-step maximum, and preserves decimal and scientific-notation precision.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/snap-number-value.ts`, `src/core/strings.ts`
Verification: `src/components/number-field/number-field.test.tsx`, `src/components/number-field/snap-number-value.test.ts`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-2.3 - Field behaviour

`NumberField` shall show each validation status (invalid, warning and pending), show dirty state, with a restore button given `showRestoreButton`, undo and redo with the field's chords, and, inside `FieldMenus`, offer the field menu, whose Clear empties the value and Set to default puts the default back.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/field/field.tsx`
Verification: `src/components/number-field/number-field.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-2.4 - Undo while typing

While the input shows text the reader has not finished (UIC-NUMBER-FIELD-2.1), the undo chord shall put back the text of the value, in one step and without changing the value, in every variant (plain, `radix`, `units`, `valueType="decimal"` and a range's inputs); text the field refused goes with its error. The next undo steps to the field's earlier value (UIC-FIELD-5.2). A redo chord does nothing over unfinished text.

Implementation: `src/components/field/field-undo.ts`, `src/components/number-field/base-ten-control.tsx`, `src/components/number-field/text-number-control.tsx`, `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/number-endpoints.tsx`
Verification: `src/components/number-field/number-field-undo.test.tsx`

## UIC-NUMBER-FIELD-3 - Affixes and fast steps

### UIC-NUMBER-FIELD-3.1 - Literal affixes

`startAdornment` and `endAdornment` shall render the caller's content in `ui-number-field__start` and `ui-number-field__end`, inside the group, around the input and within the step buttons, so a literal the locale formats cannot produce (`$ 1,000 /mo`) frames the number without becoming part of its text. The locale's own formats (currency, units, grouping such as the `en-IN` lakh) stay `formatOptions`' and the locale's. Content that renders nothing (`null`, `undefined`, a boolean or an empty string) counts as absent; `0` counts as content. The content may hold controls, such as a `Button` that switches the unit: buttons and checkboxes there are free of the field's step-button slots, need no `slot` and take none of the steppers' props, in the decimal and the radix field alike. `endAdornmentPlacement` (`NumberFieldAdornmentPlacement`) places the end adornment: at the frame's trailing edge, before the increment button (`edge`, the default), or right after the number (`value`), as a unit that reads with it (`1,250 kg`). With `value` the root publishes `data-adornment-placement="value"` and the input sits in `ui-number-field__value` beside `ui-number-field__sizer`, a copy of the text the input shows (the typed text while editing, the placeholder while empty) hidden from assistive technology, so a stylesheet can make the input as wide as its text: the adornment then follows the number as it is typed, stepped or replaced, and the free room falls after it. The reference sheet stacks the input and the sizer in one grid cell, both in the input's type, so the sizer measures the text as drawn. The reference sheet draws an adornment's text in the number's font, size, weight, figures and color, centred on the same line box as the input's text so the two share a baseline, in every size and state, with about a space (`0.25em`) between the number and a unit after it, so `50 mm` reads as one quantity; controls placed in an adornment keep their own type. The lab draws negative, decimal, long, read-only, disabled and German-formatted values with a unit after the number and at the edge, at `xs`, `sm`, `md` and `lg`. Units stay the caller's: the field names none.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/number-field-parts.tsx`, `src/utils/free-controls.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-field.test.tsx`, `e2e/number-field.spec.ts`, `e2e/number-field-displays.spec.ts`

### UIC-NUMBER-FIELD-3.2 - Modifier steps

With `largeStep`, Shift with Arrow Up or Arrow Down shall step the value by `largeStep`; with `smallStep`, Alt with the arrows steps it by `smallStep`. A modified step starts from the number the input shows, parsed in the locale as the plain arrows read it, even while that text is not yet committed; text that is empty or not yet a number steps as an empty value. Each step keeps the value within `minValue` and `maxValue`, rounds it to the precision of the value and the step, prevents the key's default and commits. Scientific notation retains its decimal precision; values finer than the platform's fixed-decimal limit retain their arithmetic result instead of throwing. An empty value steps up to the minimum and down to the maximum (zero without one), as the plain arrow keys do. A field of exact decimals has no modifier steps: a modified arrow does nothing there. A read-only or disabled field refuses the steps, and without the matching prop a modified arrow does nothing; neither does one with Ctrl or Command, also beside Shift or Alt. A modified arrow that belongs to an input method composition (`isComposing`, or key code 229) is the input method's: it neither steps nor commits, and neither does Enter. The decrement and increment buttons follow the same rules: pressed with Shift or Alt, by pointer or by Enter or Space, a button steps once by `largeStep` or `smallStep` (Shift wins when both are held), from the number the input shows, and commits; React Aria's own step and press-and-hold repeat are left out of that press, so the step is never applied twice. Without the matching prop, or while read-only or disabled, a modified press does nothing; a plain press keeps stepping by `step`. This holds in every base.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/number-field-parts.tsx`
Verification: `src/components/number-field/number-field-keys.test.tsx`, `src/components/number-field/number-field.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-3.3 - Scrub handle

`showScrubber` shall draw a scrub handle (`ui-number-field__scrubber`, holding the `scrub` glyph, a double arrow pointing both ways along the line, hidden from assistive technology, which steps with the arrow keys) after the decrement button. The reference sheet makes it as wide as the frame is tall less its border, with an `ew-resize` cursor, and darkens it under the pointer. Pressing it with the primary pointer button and dragging sideways steps the value once every 4 pixels toward the end of the line (rightward in left-to-right text, leftward in right-to-left text) by `step`, or by `largeStep` with Shift and `smallStep` with Alt, within the range; the field's value follows the drag through `onChange` and commits once when the drag ends. The handle captures the pointer and opts out of touch panning (`touch-action: none`). A read-only or disabled field refuses the drag. Becoming read-only or disabled releases capture and abandons an active scrub without a commit; unlocking requires a new press. Only the pointer that pressed the handle moves or ends the scrub. A cancelled scrub (`pointercancel` or lost capture) puts back the value it started from, through `onChange`, and commits nothing. A value the host sets during the scrub, other than the one the scrub last set, wins: the scrub is abandoned without a further change or a commit, also when the scrub ends (released, cancelled or losing capture) before another move. The vertical wheel over the handle steps the value too, one step a notch (up raises it, a trackpad's smaller deltas adding up to a step), by `step`, or by `largeStep` with Shift and `smallStep` with Alt, within the range, and commits each step as an arrow key does; steps that come faster than the field renders build on each other. The page does not scroll while the wheel is over the handle. A zoom gesture (the wheel with Ctrl or Meta) and a mostly sideways wheel stay the browser's, except a sideways wheel with Shift held, which some platforms report for Shift and a mouse wheel. A read-only or disabled field leaves the wheel to the page. In the reference sheet the step buttons and the handle scale with the frame, their glyphs take the icon size of the field's size (12 pixels at `xs` and `sm`, 14 at `md`, 16 at `lg`) and the adornments in the number's type (UIC-NUMBER-FIELD-3.1); the lab draws each display choice (step buttons, the handle alone, a unit at the edge, a unit after the number) at `xs`, `sm`, `md` and `lg`.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/number-field-parts.tsx`, `src/core/glyphs.tsx`, `src/utils/use-wheel-steps.ts`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-field.test.tsx`, `e2e/number-field.spec.ts`, `e2e/number-field-displays.spec.ts`

### UIC-NUMBER-FIELD-3.4 - Typed units

`units` (`NumberFieldUnits`) shall let a decimal field read quantities typed in other units and keep its value in its own: `unit` names the value's unit (`mm`), and `conversions` maps each other unit a reader may type to how many of `unit` one of it makes (`{ cm: 10, m: 1000, in: 25.4 }`); only such proportional conversions are read, so units with an offset (temperatures) are the caller's. The field names no units of its own. With `units` the field types into a text input with the spinbutton role (as in a nondecimal base, UIC-NUMBER-FIELD-4.1) and shows `unit` as its end adornment unless `endAdornment` is given, at the edge or after the number as `endAdornmentPlacement` says. Typed or pasted text reads as a number in the locale and `formatOptions`, so whatever the field shows reads back unchanged (its digits, such as Arabic-Indic ones, or those of any other script; its decimal sign, including when grouping is disabled or formatting hides the fractional part; its minus sign; an exponent of scientific or engineering notation, with the locale's own separator and exponent sign (`١٫٢أس٤` in Arabic, `1,2×10^4` in Swedish) or ASCII `e`, while a separator with no exponent or a second one is unreadable; and the signs the format adds, such as a percent or currency sign or a unit in any of its plural forms (`1 liter`, `2 liters`), which may be left out; negative accounting parentheses, when the format emits them, keep their negative sign with or without the currency symbol through Enter, Tab and blur; with `style: 'percent'` the number is read in hundredths, so `25%` and `25` are `0.25`). Compact notation (`1K`) is not read back, so a field with units does not take it: given `notation: 'compact'`, it writes and reads its numbers in standard notation (`12,000`), and typed compact text such as `12K` is unreadable rather than a different number. The number may be followed by one of the units, with or without spaces between them (`5cm`, `5 cm`, `0,25 m` in French); a unit matches exactly, or else in any case, the longest first, with an accent composed or not and with either micro sign (`µ` U+00B5 or `μ` U+03BC), and no locale's casing rules change that (`in` matches `IN` in Turkish), and a number alone is in `unit`. When the typing ends (Enter, Tab, focus leaving the input) the quantity times its unit's conversion, rounded to 15 significant digits so `0.1 m` reads `100`, becomes the value, snapped or validated by `commitBehavior` and the range and step as any typed number, and the input shows it in `unit`, formatted by `formatOptions` (`5cm` becomes `50`, with `mm` after it); the value, `onChange`, `onCommit` and the form value are always the number in `unit`, and assistive technology reads the value with its unit (`50 mm`). Steps start from the typed quantity. Unmatched or nested accounting parentheses and explicit leading signs within them are unreadable. The number's minus, before it or its exponent, is the locale's own or any character an exact decimal field reads as one (UIC-NUMBER-FIELD-9.3), typed or pasted, with or without spaces after it, so `–5 cm` with an en dash is `-50`; one that is no sign, as in the range `5–7`, leaves the text unreadable. Text that is not a number, or that ends in a unit the field does not read (`5 km`), never becomes the value: it stays in the input, the field reports the provider string `quantityUnreadable` with the units it reads in a locale list (`Enter a number in mm, cm, or m.`) as an error that blocks the form, and the value keeps what it was until the text is corrected or the value is replaced from outside (restore, undo, a controlled value), which also replaces the text. Empty text empties the value.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/unit-number.ts`, `src/components/number-field/locale-signs.ts`, `src/components/number-field/number-codecs.ts`, `src/components/number-field/text-number-control.tsx`, `src/core/strings/field.ts`
Verification: `src/components/number-field/unit-number.test.ts`, `src/components/number-field/number-field-units.test.tsx`, `e2e/number-field-displays.spec.ts`

### UIC-NUMBER-FIELD-3.5 - Preset steps

With `stepValues`, a list of numbers such as font sizes (`[8, 9, 10, 11, 12, 14, 18, 24]`), the increment button and plain Arrow Up shall move the value to the smallest preset above the number the input shows, and the decrement button and plain Arrow Down to the largest preset below it, and commit, so a value between presets (`13`) moves to the nearest one that way (`14` up, `12` down). The presets are read in ascending order whatever their order in the list, and those outside `minValue` and `maxValue` are left out. An empty value moves to the first preset going up and to the last going down. Past the last preset that way, the button is disabled and the key does nothing. Any number in the range can still be typed: without `step`, a typed value off the presets is kept rather than snapped or reported, and with `step` the range and step rules of UIC-NUMBER-FIELD-2.2 apply to it as usual. Distinct presets remain reachable even when less than a billionth apart. Both step buttons are disabled when no preset is in range. Each preset press, including a virtual click from assistive technology, steps once, keeping focus in the input; React Aria's own step and press-and-hold repeat are left out of it, and the mouse wheel does not step the field. Shift and Alt keep their `largeStep` and `smallStep` (UIC-NUMBER-FIELD-3.2). A read-only or disabled field refuses the steps, and an arrow that belongs to an input method composition is the input method's. An empty list steps by `step`. Presets apply to decimal fields without `units`.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/base-ten-control.tsx`, `src/components/number-field/step-values.ts`
Verification: `src/components/number-field/step-values.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-3.6 - Step button glyphs

`decrementIcon` and `incrementIcon` shall replace the `minus` and `plus` glyphs of the decrement and increment buttons, in every base, such as `DecreaseFontSizeGlyph` and `IncreaseFontSizeGlyph` beside a font size. The buttons keep their names, slots and behaviour.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/number-field-parts.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/step-values.test.tsx`, `e2e/number-field.spec.ts`

### UIC-NUMBER-FIELD-3.7 - Turning steps

`stepper="turn"` shall draw the step buttons of a field of ordinary numbers for an angle that grows counterclockwise: the increment button comes first, at the start of the field, with the `turn-counterclockwise` glyph, and the decrement button last, at the end, with the `turn-clockwise` glyph. They are named by the provider strings `numberTurnCounterclockwise` and `numberTurnClockwise` followed by the field's label (`Turn counterclockwise Angle`), keep their slots, and step, refuse and commit as UIC-NUMBER-FIELD-1.3 and 3.2 say, in every base and with `units`. `decrementIcon` and `incrementIcon` still replace the glyphs. With the step buttons drawn, the root publishes `data-stepper="turn"`. `stepper="amount"`, the default, keeps minus at the start and plus at the end, named `Decrease` and `Increase`; both sets of names now come from the provider.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/number-field-parts.tsx`, `src/components/number-field/base-ten-control.tsx`, `src/components/number-field/text-number-control.tsx`, `src/core/view-glyphs.tsx`, `src/core/strings/field.ts`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-field-stepper.test.tsx`, `e2e/number-field.spec.ts`

## UIC-NUMBER-FIELD-4 - Number bases

### UIC-NUMBER-FIELD-4.1 - Radix input

`radix` is 10 by default, or 2, 8 or 16. Decimal input retains locale formatting and fractional precision. Nondecimal input edits safe integers, accepts an optional matching prefix and either case, and displays 0b, 0o or 0x after the sign. Digits of every script are read (`１２` is 12). Its minus is the hyphen or any other character an exact decimal field reads as one (UIC-NUMBER-FIELD-9.3). A malformed entry or fraction restores the previous formatted value on commit. Empty input is null. Changing the base preserves the numeric value.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/text-number-control.tsx`, `src/components/number-field/radix-number.ts`
Verification: `src/components/number-field/radix-number.test.ts`, `src/components/number-field/number-radix.test.tsx`, `e2e/number-radix.spec.ts`

### UIC-NUMBER-FIELD-4.2 - Numeric behavior and units

Each base preserves numeric values, range and step behavior, modifier stepping, scrubbing, disabled/read-only state, validation, restore and field history. In every base the plain arrows and steppers step by `step` onto the step grid and stop at the last reachable step below `maxValue`, as in a decimal field; a modified arrow steps by its configured step and does nothing without one. The group publishes `data-focus-within` in every base, so the reference frame shows keyboard focus alike. Nondecimal spinbuttons report the numeric value and formatted value text to assistive technology and submit the decimal numeric value under `name`. External fractional or unsafe values remain visible and invalid. `startAdornment` and `endAdornment` combine units with every base; Intl format options apply to decimal input.

Implementation: `src/components/number-field/number-field.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/number-radix.test.tsx`, `e2e/number-radix.spec.ts`

## UIC-NUMBER-FIELD-5 - Slider display

### UIC-NUMBER-FIELD-5.1 - Field control

`display="slider"` shall draw the number as a slider: a `Field` around a slider group (`ui-number-field__slider`, role `group`) built on React Aria's `Slider`, `SliderTrack`, `SliderFill`, `SliderThumb` and `SliderOutput`, with `useFieldControl`. Its root is the field's root, which carries `ui-number-field` beside `ui-field` and publishes `data-display="slider"`. Its props are `NumberSliderFieldProps`: the field's props (`FieldInputProps<number>`) but `isRequired` and `emptyValue`, since a slider always holds a value and is never required or cleared, plus the range, step, format and the track props this section lists; the number input's own props (steppers, adornments, scrubber, units, radix) do not apply. The value is a number: a field given no value, committed value or default starts at the minimum. The color sliders of a [Color Field](COLOR-FIELD.md) are a different control. While a thumb moves, by a drag or a key press, each new value goes through `onChange`; when the drag or key press ends the field commits (`onCommit`) and calls `onChangeEnd` with the value.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-5.2 - Range, step and format

`minValue` (0 by default), `maxValue` (100 by default) and `step` (1 by default) shall bound the value, which the slider keeps within the range and on the step. The field holds one normalized value, the one the thumbs, output, ARIA values and form inputs show, so validation, dirty state, restore and every callback see it too: a given `value`, `defaultValue` or `committedValue` is snapped to the nearest step from the minimum (preserving both the minimum's and the step's decimal precision, `0.05` with a step of `0.1` staying `0.05` and `0.1 + 0.2` reading `0.3`), clamped into the range (above the last step, the last step; `Infinity` the last step and `-Infinity` the minimum), `NaN` read as the minimum, and a range's ends are put in order. A given or held value off the grid (as when the bounds or the step change) moves onto it as a change (`onChange`), not a commit, so an owner can take the value on screen; it is reported once for each value given, so an owner that renders again on the change but keeps passing the same value is not told again. Once the value is on the grid again, a later move of that same value off it is reported again. A `minValue` or `maxValue` that is not a finite number reads as its default and a `step` that is not finite and above 0 reads as 1 ([UIC-COMPOSITION-7.1](COMPOSITION.md#uic-composition-71---sizes-and-counts)). Normalization shall be idempotent, remain on the minimum-relative step grid and never exceed the bounds: a maximum of `0.099` with minimum `0` and step `0.1` yields `0`, while minimum `0.05`, maximum `1` and step `0.1` stop at `0.95`. Only floating-point roundoff in the maximum step count may admit a nearby integer count, and the reconstructed step must remain within the maximum. Large, exactly representable step counts preserve nearest-step selection: with minimum `0` and step `2`, `2251799813685248.5` snaps to `2251799813685248`, and maximum `4503599627370495.5` stops at `4503599627370494`. Valid initial or external values shall remain unchanged without calling `onChange`, `onCommit` or `onChangeEnd`. `snapToStep(value, grid)` and `normalizeSliderValue(value, grid)` give that value. `formatOptions` (`Intl.NumberFormat` options) shall format the value in the `UiProvider` locale ([PROVIDER.md](PROVIDER.md)), in the value output and in each thumb's `aria-valuetext`.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`, `src/components/number-field/slider-values.ts`, `src/components/number-field/snap-number-value.ts`
Verification: `src/components/number-field/number-slider.test.tsx`, `src/components/number-field/number-range.test.tsx`, `src/components/number-field/slider-values.test.ts`, `e2e/number-field-slider.spec.ts`, `src/utils/number-props-components.test.tsx`

### UIC-NUMBER-FIELD-5.3 - Track, fill and thumb

The slider shall draw a track (`ui-number-field__track`) holding the fill (`ui-number-field__fill`) and one thumb per value (`ui-number-field__thumb`). The slider positions the thumb along the track and sizes the fill with functional inline styles: the fill runs from the minimum, or from `fillOffset` (so a slider around zero fills from 0), to the value. Pressing the track moves the nearest thumb to the press, and dragging a thumb or the track moves it with the pointer. A drag maps the pointer's travel onto the track's length, so a stylesheet keeps that length steady while a thumb moves: the reference sheet keeps the restore button's room at the end of the slider row whenever the field draws restore buttons (`--ref-field-restore-room`), so the button, which shows once the value differs from the committed one, never covers the output and the track keeps its length, and gives the output a fixed width. The number input's rule that lays the button over the end of its frame applies to the input only, not to the slider display.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-5.4 - Value label

`valueLabel` shall choose where the value shows and publish it as `data-value-label` on the root: `output` (the default) draws a value output (`ui-number-field__output`, an `<output>` for the thumbs that does not announce itself) before the track, with the formatted value or range; `input` draws a number input per value before the track (`ui-number-field__endpoints`, UIC-NUMBER-FIELD-8.5) that edits it, named like its thumb, while the thumbs keep the field's control and its form value; `thumb` draws each thumb's formatted value in `ui-number-field__thumb-label` inside the thumb, hidden from assistive technology, which the reference sheet shows above the thumb while it is hovered, focused or dragged; `none` draws neither.

Implementation: `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-5.5 - Marks

`marks` shall draw one `ui-number-field__mark` per entry inside the track, at its `value`, positioned with functional inline styles (`inset-inline-start` as a percentage of the track, or `bottom` on a vertical slider), with its `label` in `ui-number-field__mark-label`. A mark within the filled part publishes `data-in-range`. Marks are a visual scale, hidden from assistive technology: each thumb reports its own value. Pressing a mark's label presses the track there.

Implementation: `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-5.6 - Orientation and size

`orientation` (`horizontal` by default, or `vertical`) shall lay the track out along that axis, publish `data-orientation` on the box, the track, the fill and the output, and turn the thumb's drag and arrow keys to that axis. A horizontal slider follows the direction of the `UiProvider` locale, as React Aria reads it: in a right-to-left locale the minimum sits at the right end, the fill grows leftward, a thumb sits at its value measured from the right, Arrow Left raises the value and Arrow Right lowers it, and a drag toward the left raises it. The locale, not the DOM's `dir`, sets this direction, so a right-to-left region sets both (a provider with a right-to-left locale around content with `dir="rtl"`); a vertical slider is the same in both directions. `size` (`xs`, `sm`, `md` by default, `lg`) is the field's size (UIC-FIELD-1.10), which also sizes the track and thumb. The Number Field lab draws the slider display and ranges beside the number input, in every field state at `xs`, `sm`, `md` and `lg`.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-5.7 - Hooks and caller attributes

The slider display shall carry the hooks below on top of the field's, append the caller's `className` to their root and forward caller `data-*` attributes to it. A caller `id` goes on the root; the group's id derives from it (`<id>-control`) and each thumb input's from the group's (`<id>-control-0`, `<id>-control-1`). `aria-details` names an element with details about the slider; it takes no other props than the field's and those this spec lists.

Implementation: `src/components/number-field/number-slider.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`

### UIC-NUMBER-FIELD-5.8 - Scale

`scale` shall set how values lie along the track, for a single thumb and a range: `linear` (the default, on React Aria's `Slider`), where equal distances are equal differences; `logarithmic`, where equal distances are equal ratios, so on a 1 to 1000 track 10 sits a third of the way and 100 two thirds; or a `NumberSliderScale`, the caller's monotonic map whose `toPosition(value, bounds)` gives a value's position from 0 at `minValue` to 1 at `maxValue` and whose `toValue(position, bounds)` is its inverse (`logarithmicScale` is the built-in one). The scale changes only positions: the thumbs, the fill and its `fillOffset`, the marks and a press or drag on the track place values by it, on React Aria's own track, fill, thumb and output parts over a scaled slider state. Everything else stays in values: the field's value and every callback, validation, the thumbs' `aria-valuenow`, `aria-valuemin`, `aria-valuemax` and `aria-valuetext`, the output, the thumb labels, the value inputs and the submitted form values, so no caller converts coordinates. `minValue`, `maxValue` and `step` are values too: a position from the pointer becomes the value there, snapped onto the step grid (UIC-NUMBER-FIELD-5.2), and the ends of the track are the bounds. An arrow key moves one `step`, Page Up and Page Down move a tenth of the track (at least one step), and Home and End go to the ends. `minStepsBetweenThumbs` keeps its distance in values (`minStepsBetweenThumbs × step`). Vertical orientation, right-to-left locales, controlled values, reset, and the disabled and read-only states behave as on a linear track. A linear range wider than the largest representable number keeps its thumb, marks and fill aligned. Finite positive logarithmic bounds retain their mapping when their ratio exceeds the largest representable number. A `logarithmic` scale over a `minValue` or `maxValue` that is not above 0 has no positions, so the field throws a `RangeError` instead of drawing a linear track.

Implementation: `src/components/number-field/slider-scale.ts`, `src/components/number-field/scaled-slider.tsx`, `src/utils/adapted-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`
Verification: `src/components/number-field/slider-scale.test.ts`, `src/components/number-field/number-slider-scale.test.tsx`, `e2e/number-field-slider.spec.ts`

## UIC-NUMBER-FIELD-6 - Accessibility and keyboard

### UIC-NUMBER-FIELD-6.1 - Names and descriptions

The group shall carry the field label as its `aria-label`, because each thumb is named after the group's own name. Each thumb holds a visually hidden native range input (role `slider`) named by the field label (UIC-NUMBER-FIELD-8.4 for a range), described by the field's description, decoration and message, and reporting its formatted value in `aria-valuetext`. While invalid, each input carries `aria-invalid="true"` and `aria-errormessage` naming the message.

Implementation: `src/components/number-field/number-slider-parts.tsx`, `src/components/number-field/number-slider.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-6.2 - Keyboard and states

Tab shall reach each thumb in order. Arrow Right and Arrow Up shall step the focused thumb's value up and Arrow Left and Arrow Down down by `step` (mirrored for Right and Left in right-to-left locales); Shift with an arrow, Page Up and Page Down step by a page, a tenth of the range rounded to a multiple of the step; Home and End move to the lowest and highest value the thumb may take. Each thumb publishes `data-focused`, `data-focus-visible` (keyboard focus only), `data-hovered` and `data-dragging` while it is dragged.

Implementation: `src/components/number-field/number-slider-parts.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-6.3 - Disabled and read-only

A disabled slider (`isDisabled`, or a disabled `Fieldset` around it) shall disable its thumb inputs natively, leave the tab order and publish `data-disabled` on the box, the track, the fill, the output and the thumbs. A read-only slider keeps its thumbs focusable and its value readable, marks each thumb `aria-readonly="true"`, and refuses every change: its thumbs do not move and `onChange`, `onCommit` and `onChangeEnd` are not called.

Implementation: `src/components/number-field/number-slider-parts.tsx`, `src/components/field/field-state.ts`
Verification: `src/components/number-field/number-slider.test.tsx`

## UIC-NUMBER-FIELD-7 - Field behaviour

### UIC-NUMBER-FIELD-7.1 - Validation, dirty state and undo

The slider display shall show each validation status from `validate` (invalid, warning and pending), show dirty state, with a restore button given `showRestoreButton` that puts the committed value back and focuses the first thumb, undo and redo with the field's chords pressed on a thumb, and, inside `FieldMenus`, offer the field menu, whose Set to default puts the default back.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/field/field.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-7.2 - Forms

With `name`, a form shall submit a slider's value under that name. A range takes `startName` and `endName` instead and submits each end once under its own name. Errors a [Form](FORM.md) gives in `validationErrors` under `startName` or `endName` belong to the field ([UIC-FIELD-3.9](FIELD.md#uic-field-39---external-errors)): it shows them, they block the form's submission, and each clears once its own end changes, while the other end's error stays until a new errors object or its own end changes. The field's control reference is the first thumb's input, so a form's submit validation focuses it and the native behavior's custom validity (UIC-FIELD-3.10) blocks a native submit through it.

Implementation: `src/components/number-field/number-slider-parts.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

## UIC-NUMBER-FIELD-8 - Range

### UIC-NUMBER-FIELD-8.1 - Two thumbs

`range` shall make the field hold a range, a start and an end (`NumberRange`, `[number, number]`), with `NumberRangeFieldProps`: the slider display's props, but `name`, plus `startName`, `endName` and `minStepsBetweenThumbs`. Its root publishes `data-range`. With `display="slider"` it renders the slider's parts with two thumbs, so every slider rule applies to it. A field given no value, committed value or default starts at the whole range, the fill runs between the thumbs and the output shows the formatted range.

Implementation: `src/components/number-field/number-slider.tsx`, `src/components/number-field/number-slider-parts.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-8.2 - Thumbs never cross

Each thumb of a range shall stop at the other one, by drag, track press and keyboard alike: the start never passes the end and the end never passes the start.

Implementation: `src/components/number-field/number-slider.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-8.3 - Minimum distance

`minStepsBetweenThumbs` (0 by default) shall keep that many steps between the thumbs: the thumb that moves stops that far from the other, within the range. `keepThumbsApart(next, previous, bounds)` gives the range after a move from the previous one, holding back the thumb that moved, and keeps a change that moves both thumbs as it is. Thumbs already closer than that (a value set from outside, or the range's end) never jump apart: a move that brings them closer is refused and one that moves them apart is kept as it is. The spaced range is snapped onto the grid (UIC-NUMBER-FIELD-5.2), so a fractional step gives `0.2`, not `0.19999999999999998`.

Implementation: `src/components/number-field/number-slider.tsx`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-8.4 - Thumb names

The start thumb shall be named by the provider string `rangeMinimum` and the end thumb by `rangeMaximum`, each followed by the field label (`Minimum Price`, `Maximum Price`).

Implementation: `src/components/number-field/number-slider.tsx`, `src/core/strings/field.ts`
Verification: `src/components/number-field/number-slider.test.tsx`, `e2e/number-field-slider.spec.ts`

### UIC-NUMBER-FIELD-8.5 - Range inputs

A range without `display="slider"` (`display="field"`, the default) shall draw no track: its control is a start and an end number input (`ui-number-field__endpoints` holding a `ui-number-field__endpoint` per end, React Aria's `NumberField` around a `ui-number-field__input`) with a dash between them (`ui-number-field__separator`, hidden from assistive technology). Each input is named like its thumb (UIC-NUMBER-FIELD-8.4), described by the field's description and message, formats and parses its end in the locale with `formatOptions` as the plain field does (a typed dot, percents and refused grouping, UIC-NUMBER-FIELD-1.2; the field reports the first refused end), and steps it with the arrow keys within the range and on the step. A typed end takes effect on Enter, when focus leaves the input and on each arrow step, and commits; an end whose text the reader did not edit stays as it is (UIC-NUMBER-FIELD-2.1); the range keeps its ends in order and `minStepsBetweenThumbs` steps apart, as the thumbs do (UIC-NUMBER-FIELD-8.3). The start input is the field's control and submits under `startName`, the end input under `endName`: each submits the end the range holds, never the text being typed. Read-only inputs refuse edits and disabled ones leave the tab order. The same inputs edit the value before the track with `valueLabel="input"` (UIC-NUMBER-FIELD-5.4), where the thumbs submit it.

Implementation: `src/components/number-field/number-endpoints.tsx`, `src/components/number-field/number-slider.tsx`, `labs/reference/number-field.css`
Verification: `src/components/number-field/number-range.test.tsx`, `src/components/number-field/number-field-form.test.tsx`, `e2e/number-field-slider.spec.ts`

`valueType="number"` is the default; ordinary inputs, sliders and ranges keep number values.
`valueType="decimal"` selects exact `string | null` values and callbacks. Exact mode supports a single field;
slider, range, radix, units, scrubbers and preset-number combinations are rejected by the public types.
Both modes hide step buttons by default and share the same styling hooks and lab.

## UIC-NUMBER-FIELD-9 - Exact decimal value

### UIC-NUMBER-FIELD-9.1 - Field control

`NumberField valueType="decimal"` shall render a `Field` around a text field element (`ui-number-field__box`) holding a group (`ui-number-field__group`) with a decrement button, the input (`ui-number-field__input`) and an increment button. Its root is the field's root, which carries `ui-number-field` beside `ui-field`. The value is a decimal string or `null` for an empty field, which a field given no value, committed value or default starts with and Clear sets. The value, default, committed value, `onChange` and `onCommit` all take and give `string | null`.

Implementation: `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`, `src/components/number-field/number-field-props.test.tsx`

### UIC-NUMBER-FIELD-9.2 - Canonical decimals

A canonical decimal shall be an optional `-`, the whole digits without leading zeros and, when the value has a fraction, a `.` and its digits without trailing zeros, with no exponent and no `-0` (`0`, `-12.5`, `9007199254740993`). Every value the field sets (from typing, stepping, snapping and rounding) is canonical, and `toCanonicalDecimal(text)` gives the canonical form of any plain decimal text (`+1.50` reads `1.5`) or `null` for other text. A value the host gives is kept as given: a non-canonical decimal (`1.50`) shows and validates as its decimal and is never rewritten until the reader edits or steps it, and text that is no decimal shows as given and reports `decimalUnreadable` with the validity `badInput`. The field never converts a value through `Number` or `parseFloat`: `9007199254740993` and a value with more fraction digits than a number holds round-trip unchanged through typing, `onChange`, `onCommit`, controlled updates and the submitted form value.

Implementation: `src/components/number-field/decimal.ts`, `src/components/number-field/decimal-value-field.tsx`
Verification: `src/components/number-field/decimal.test.ts`, `src/components/number-field/decimal-value-field.test.tsx`, `e2e/number-field-exact.spec.ts`

### UIC-NUMBER-FIELD-9.3 - Locale text

The input shall show the value in the `UiProvider` locale: the whole part as `Intl.NumberFormat` writes that exact integer (its sign and, with `formatOptions.useGrouping`, `true` by default, its grouping), then the locale's decimal separator and every fraction digit in the locale's digits, padded with zeros to `formatOptions.minimumFractionDigits`. Nothing is rounded for display. Reading the reader's text refuses malformed grouping as UIC-NUMBER-FIELD-1.2 says (`decimalUnreadable`), skips group separators and spaces, reads the digits of every script as ASCII ones and the full-width stop and comma as `.` and `,`, a minus as the hyphen-minus (`-`), the minus sign (`−`, U+2212), the figure dash (U+2012), the en dash (`–`, U+2013), the small hyphen-minus (U+FE63) or the full-width hyphen-minus (`－`, U+FF0D), and the locale's decimal separator as the decimal point; where the locale does not group with `.`, a `.` reads as the decimal point too, so a pasted `1.5` reads in `fr-FR`. Empty text is an empty value. The input's `inputMode` is `decimal`.

Implementation: `src/components/number-field/decimal-locale.ts`, `src/components/number-field/locale-signs.ts`
Verification: `src/components/number-field/decimal-locale.test.ts`, `src/components/number-field/decimal-value-field.test.tsx`, `e2e/number-field-exact.spec.ts`

### UIC-NUMBER-FIELD-9.4 - Draft and commit

Typing shall change the input's text only: the draft stays apart from the value, which changes when Enter, Tab or focus leaving the field reads the draft, and Enter and leaving the field commit (UIC-FIELD-1.11). A draft that spells a decimal becomes the value, rounded and snapped (UIC-NUMBER-FIELD-10); a draft that spells none stays in the input and reports `decimalUnreadable` (validity `badInput`) until the reader corrects it, and the value keeps its last decimal. Leaving a field the reader did not edit changes nothing. An Enter that belongs to an input method composition is the input method's. A new controlled value, a restore, undo or the field menu replaces the draft with the value’s text. After a readable edit or step, the field shows the accepted value. When an owner declines or delays the change, the visible text, ARIA value and submitted value keep reflecting the current prop.

Implementation: `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`, `e2e/number-field-exact.spec.ts`

### UIC-NUMBER-FIELD-9.5 - Form value

With `name`, the field shall submit its value through a hidden input as the value text (canonical whenever the field set it), and an empty value as an empty string; the visible input has no name. A disabled field submits nothing. A native form reset puts back the value the field had when it mounted, as for every field.

Implementation: `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`

## UIC-NUMBER-FIELD-10 - Exact rules

### UIC-NUMBER-FIELD-10.1 - Bounds and step

`minValue`, `maxValue` and `step` shall be decimal strings (`1000.5`). One in another shape (`1,000`, a locale's text) is not a rule: the field ignores it and warns once in development builds, naming the prop and its text. With `step`, values lie on a step grid that counts from `minValue`, or `0` without one; without `step` there is no grid, values only keep within the bounds, and the arrows and buttons add or subtract `1`. Every comparison and step is exact: steps of `0.1` from `0` reach `0.3`, never `0.30000000000000004`.

Implementation: `src/components/number-field/decimal.ts`, `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/decimal-rules.ts`
Verification: `src/components/number-field/decimal.test.ts`, `src/components/number-field/decimal-value-field.test.tsx`

### UIC-NUMBER-FIELD-10.2 - Scale and rounding

`scale` shall be the number of fraction digits the value keeps at most. A typed or stepped value with more is rounded to `scale` digits by `roundingMode`: `halfExpand` (the default) rounds half away from zero, `halfEven` rounds half to the even digit and `trunc` drops the extra digits. Without `scale` the field keeps every typed fraction digit. A finite scale counts whole digits, rounded down and bounded below by zero. A non-finite scale leaves precision unrestricted.

Implementation: `src/components/number-field/decimal.ts`, `src/components/number-field/decimal-value-field.tsx`
Verification: `src/components/number-field/decimal.test.ts`, `src/components/number-field/decimal-value-field.test.tsx`

### UIC-NUMBER-FIELD-10.3 - Commit behavior

`commitBehavior` shall say what reading the draft does with a value outside the rules: `snap` (the default) clamps it into the range and, with a `step`, moves it to the nearest step (half a step away from the origin), so a range end off the grid stops at the last step inside it; `validate` keeps it, rounded to the scale, and the field reports it. When a step and scale both apply, snapping and stepping use only grid points that fit the scale. With `step="0.05"` and `scale={1}` the reachable points from zero are 0, 0.1, 0.2 and so on. Without a step, clamping uses the closest boundaries inside the range that fit the scale.

Implementation: `src/components/number-field/decimal-rules.ts`, `src/components/number-field/decimal.ts`
Verification: `src/components/number-field/decimal-value-field.test.tsx`, `src/components/number-field/decimal.test.ts`

### UIC-NUMBER-FIELD-10.4 - Validation

A value below `minValue` shall report `rangeUnderflow` and one above `maxValue` `rangeOverflow`, with the provider's messages and the bound in the locale; a value off the step grid of a given `step`, or with more fraction digits than `scale`, reports `stepMismatch` with the step (or the scale's smallest step, `0.01` for 2). An empty value passes these checks unless required. When the bounds, step and scale allow no value, the field reports `decimalNoValues` (`customError`), leaves typed values rounded as in `validate` mode and disables stepping. These checks precede the caller’s `validate`.

Implementation: `src/components/number-field/decimal-value-field.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`

### UIC-NUMBER-FIELD-10.5 - Stepping

Arrow Up and Arrow Down, and the increment and decrement buttons, shall step the decimal the input shows (the draft's, or the value while the draft spells none) to the next reachable grid point in that direction (by `1` without a `step`) and commit. A value at the last reachable point stays there. An empty field starts at the first reachable point from `minValue`, or at the reachable point nearest zero when no minimum was given. The buttons are named by the provider strings `numberIncrease` and `numberDecrease` followed by the field's label, stay out of the tab order, keep focus in the input and are disabled when no reachable step lies in their direction from the shown draft or value. For example, with a step of 3 from 0 and a maximum of 10, Increase is disabled at 9. An arrow that cannot move sends no change or commit, and an arrow with Shift, Alt, Ctrl or Command does nothing: a decimal field has no modifier steps. The buttons are drawn only with `showStepper` (`data-show-stepper` on the root); without it, the default, the arrows still step.

Implementation: `src/components/number-field/decimal-value-field.tsx`, `src/components/number-field/text-number-control.tsx`
Verification: `src/components/number-field/number-field-keys.test.tsx`, `src/components/number-field/decimal-value-field.test.tsx`, `e2e/number-field-exact.spec.ts`

## UIC-NUMBER-FIELD-11 - Accessibility and states

### UIC-NUMBER-FIELD-11.1 - Spinbutton

The input shall have the role `spinbutton`, be named by the field's label, described by its description and message, and carry `aria-required` and `aria-invalid` as the field's state says. Its `aria-valuetext` is the value's exact locale text and `aria-valuemin`, `aria-valuemax` and `aria-valuenow` approximate the bounds and value as numbers for assistive technology only. A read-only field keeps its text selectable but refuses edits and steps and disables its buttons; a disabled field disables the input and its buttons.

Implementation: `src/components/number-field/decimal-value-field.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`, `e2e/number-field-exact.spec.ts`

### UIC-NUMBER-FIELD-11.2 - Field behaviour

`NumberField valueType="decimal"` shall show each validation status, show dirty state, with a restore button given `showRestoreButton`, undo and redo with the field's chords, and, inside `FieldMenus`, offer the field menu, whose Clear empties the value, Reset puts the committed value back and Set to default puts the default back.

Implementation: `src/components/number-field/decimal-value-field.tsx`, `src/components/field/field.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`

### UIC-NUMBER-FIELD-11.3 - Hooks and caller attributes

The field shall carry the hooks below on top of the field's, append the caller's `className` to its root and forward `id`, `ref` and caller `data-*` attributes to it. Each field holds its own draft, so several fields on a page are independent.

Implementation: `src/components/number-field/decimal-value-field.tsx`
Verification: `src/components/number-field/decimal-value-field.test.tsx`

## Hooks

| Hook                           | Kind      | Values                             | Description                                                                                  |
| ------------------------------ | --------- | ---------------------------------- | -------------------------------------------------------------------------------------------- |
| `ui-number-field`              | root      |                                    | The field's root (also `ui-field`).                                                          |
| `ui-number-field__box`         | slot      |                                    | The React Aria number field element.                                                         |
| `ui-number-field__group`       | slot      |                                    | The group around the input and the step buttons.                                             |
| `ui-number-field__decrement`   | slot      |                                    | The decrement button.                                                                        |
| `ui-number-field__scrubber`    | slot      |                                    | The scrub handle.                                                                            |
| `ui-number-field__start`       | slot      |                                    | The start adornment.                                                                         |
| `ui-number-field__value`       | slot      |                                    | With the end adornment after the number: the input and sizer.                                |
| `ui-number-field__input`       | slot      |                                    | The text input.                                                                              |
| `ui-number-field__sizer`       | slot      |                                    | A hidden copy of the input's text, beside it in the value.                                   |
| `ui-number-field__end`         | slot      |                                    | The end adornment.                                                                           |
| `ui-number-field__increment`   | slot      |                                    | The increment button.                                                                        |
| `ui-number-field__slider`      | slot      |                                    | The slider display's React Aria slider (role `group`).                                       |
| `ui-number-field__output`      | slot      |                                    | The slider's value output.                                                                   |
| `ui-number-field__track`       | slot      |                                    | The slider's track.                                                                          |
| `ui-number-field__fill`        | slot      |                                    | The filled part of the track.                                                                |
| `ui-number-field__mark`        | slot      |                                    | A mark on the track.                                                                         |
| `ui-number-field__mark-label`  | slot      |                                    | A mark's label.                                                                              |
| `ui-number-field__thumb`       | slot      |                                    | A thumb, holding its hidden range input.                                                     |
| `ui-number-field__thumb-label` | slot      |                                    | A thumb's value, with `valueLabel="thumb"`.                                                  |
| `ui-number-field__endpoints`   | slot      |                                    | A range's start and end inputs, or the inputs before a track.                                |
| `ui-number-field__endpoint`    | slot      |                                    | One value's React Aria number field, around its input.                                       |
| `ui-number-field__separator`   | slot      |                                    | The dash between a range's inputs.                                                           |
| `data-value-type`              | attribute | `decimal`                          | On the root: exact decimal string mode.                                                      |
| `data-show-stepper`            | state     | `true`                             | On the root: the step buttons are drawn.                                                     |
| `data-stepper`                 | attribute | `turn`                             | On the root: the step buttons turn (UIC-NUMBER-FIELD-3.7).                                   |
| `data-adornment-placement`     | attribute | `value`                            | On the root: the end adornment follows the number.                                           |
| `data-invalid`                 | state     | `true`                             | On the box, the group and the input: invalid (React Aria).                                   |
| `data-required`                | state     | `true`                             | On the box: a value is required (React Aria).                                                |
| `data-readonly`                | state     | `true`                             | On the box and the group: read-only (React Aria).                                            |
| `data-disabled`                | state     | `true`                             | On the box, the group, the input, the buttons and the slider's parts (React Aria).           |
| `data-hovered`                 | state     | `true`                             | On the group, the input, the buttons, the track, the fill and a thumb: hovered (React Aria). |
| `data-focus-within`            | state     | `true`                             | On the group: focus is inside it (React Aria).                                               |
| `data-focused`                 | state     | `true`                             | On the input, the buttons and a thumb: focused (React Aria).                                 |
| `data-focus-visible`           | state     | `true`                             | On the group, the input, the buttons and a thumb (React Aria).                               |
| `data-pressed`                 | state     | `true`                             | On the buttons: being pressed (React Aria).                                                  |
| `data-radix`                   | attribute | `2`, `8`, `10`, `16`               | Number base on root.                                                                         |
| `data-display`                 | attribute | `slider`                           | On the root: the slider display.                                                             |
| `data-range`                   | state     | `true`                             | On the root: the field holds a range.                                                        |
| `data-size`                    | attribute | `xs`, `sm`, `md`, `lg`             | On the root: the field's size, also the slider's track and thumb.                            |
| `data-value-label`             | attribute | `output`, `input`, `thumb`, `none` | On a slider display's root: where the value shows.                                           |
| `data-orientation`             | attribute | `horizontal`, `vertical`           | On the slider, the track, the fill and the output (React Aria).                              |
| `data-in-range`                | state     | `true`                             | On a mark within the filled part.                                                            |
| `data-dragging`                | state     | `true`                             | On a thumb being dragged (React Aria).                                                       |
