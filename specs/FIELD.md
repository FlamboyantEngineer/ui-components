# Field

The field base every field control is built on. `useFieldState` is the controller: it holds or relays a field's value, knows its committed value, validates it, tracks dirty state and keeps a per-field undo history. `Field` lays a field out around its control: the label, the control, the restore and help buttons, a decoration slot for the host's badges, the description and the validation message. `FieldMenus` optionally adds a context menu of field actions to a field or group of fields. It hands the control the ids and ARIA attributes it needs through a render function, so any control (a text input, a select trigger, a custom widget) becomes a field. `getFieldUndo` lets a host's shortcut handler undo or redo the focused field, and `FieldRestoreButton` restores a value wherever a control offers one. `validateString` checks text against length and format rules. Field controls (a text field, a number field) share their props through `FieldInputProps`, text controls also through `FieldTextInputProps`, and build on `useFieldControl` and `toAriaControlProps`. `FieldPreviousValue` shows a value an edit replaced or removed, beside the current one. A field shows its validation when its validation mode allows, can check its value asynchronously, shows external errors by name, and can report its error to the browser's constraint validation; the nearest [Form](FORM.md) or `Fieldset` hands it defaults through the field scope. An external form controller, such as React Hook Form, can own its fields instead through `onLeave`, `controlRef` and `errorMessage`. `Fieldset` groups fields under a legend and disables them together.

## UIC-FIELD-1 - Layout

### UIC-FIELD-1.1 - Label and control

`Field` shall draw its `label` text in a `<label>` element (`ui-field__label`) for the control, and call its `children` with the control's props: an `id` the label points at, `aria-labelledby` naming the label (`aria-label` in the `control-only` layout), the description and state attributes below, and a `ref` through which the control publishes its element. The control's accessible name is the label text; pressing the label focuses the control, a control that is a group (a date's segments, a slider, radios) by the element focus enters it by, without changing the value. The label text is drawn through `TextMatch`, so a `TextMatchProvider` above the field highlights matching label text without changing the name.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`, `e2e/field.spec.ts`, `e2e/date-time-field.spec.ts`

### UIC-FIELD-1.2 - Label layouts

`labelLayout` shall choose where the label sits and publish it as `data-label-layout`: `label-control` (the default) puts the label before the control, `control-label` after it, `label-colon-control` before it followed by the provider's `labelColon` punctuation (`ui-field__colon`, hidden from assistive technology; `:` in English, a spaced colon in French, a full-width colon in Japanese), `control-only` draws no label: the control is named by `aria-label` with the label text instead, and `responsive` puts the label before the control and lets the stylesheet choose by the field's width (shadcn/ui's `responsive` orientation). The reference sheet stacks `label-control` and lays the other layouts on one row; a `responsive` field fills its container's width and stacks below 28rem, and from 28rem puts the label in a column beside the control, with the description and message under the control. In `label-colon-control` the description and message start under the control, not the label, wrapped lines included, so they line up with the input in either reading direction; the label column takes at most half the field. A message holding a list (several issues drawn by `renderMessage`) has no indent or bullets, so its text starts where a single message does.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`, `labs/reference/field.css`
Verification: `src/components/field/field.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-1.3 - Description

`description` shall render in `ui-field__description` below the control and be the first reference of the control's `aria-describedby`. Content that renders nothing (`null`, `undefined`, a boolean or an empty string) draws no description; any other content, `0` included, draws it.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-1.4 - Help

`help` shall describe the control and appear inline below it in a `ui-field__description` slot. `showHelpButton` (off by default) shall instead draw a help button (`ui-field__help`, a `Button` with the `help` glyph) after the control, named by the provider string `fieldHelp` from the label (`Help for <label>`). The button shows the help in a `Tooltip` on hover and keyboard focus, and a hidden copy of the help describes the button, so the help is announced when the button is reached even before the tooltip opens. Inside `FieldMenus` an enabled field without the button keeps the description hidden and offers its help through the menu's Help (UIC-FIELD-6.5).

Implementation: `src/components/field/field-parts.tsx`, `src/components/field/field-help.tsx`, `src/core/strings.ts`
Verification: `src/components/field/field.test.tsx`, `src/components/field/field-menu.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-1.5 - Required marker

A required field (`isRequired`) shall draw an asterisk in `ui-field__required` inside its label (when the layout draws one), hidden from assistive technology, publish `data-required` on its root and give its control `aria-required="true"`, so the requirement is announced from the control rather than from the asterisk.

Implementation: `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-1.6 - Decoration

`decoration` shall render the host's marks for the field (badges, state labels) in `ui-field__decoration` after the field's buttons. The decoration describes the control: its id follows the description in the control's `aria-describedby`. Content that renders nothing (`null`, `undefined`, a boolean or an empty string) draws no decoration and no `aria-describedby` reference (the same holds for `description` and `help`); any other content, `0` included, draws it.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-1.7 - Read-only and disabled

A read-only (`isReadOnly`) or disabled (`isDisabled`) field shall publish `data-readonly` or `data-disabled` on its root and pass `readOnly` or `disabled` to its control. It refuses every change (UIC-FIELD-2.4) and never shows dirty state. It still shows its validation, but never blocks its form's submit or counts in its validity (UIC-FORM-1.2), since the reader cannot correct it. Inside `FieldMenus`, a disabled field has no field menu and a read-only field keeps its menu with Clear, Reset and Set to default disabled.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`, `src/components/field/field-menu.tsx`
Verification: `src/components/field/field.test.tsx`, `src/components/field/field-menu.test.tsx`

### UIC-FIELD-1.8 - Hooks and caller attributes

`Field` shall carry the hooks below, append the caller's `className` and forward caller `data-*` attributes to its root. A caller `id` goes on the root and every part's id derives from it (`<id>-control`, `<id>-label`, `<id>-description`, `<id>-decoration`, `<id>-message`); without one the ids derive from a generated id.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-1.9 - Interaction states

`Field` shall publish on its root `data-focused` while focus is inside the field (its control, its buttons and the popovers they open, which React's focus events reach through portals), `data-touched` once focus has left the field (`state.touch()`) and `data-filled` while the value is not empty (UIC-FIELD-3.1), so a stylesheet can wait for interaction. Focus moving between the field's parts never leaves it, even when the browser renders between the blur and the focus: focus that moves out of the root's elements leaves the field only once it has landed outside the field and its popovers.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-focus.ts`, `src/components/field/field-state.ts`
Verification: `src/components/field/field-form.test.tsx`, `src/components/field/field-focus.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-1.10 - Size

`size` (`xs`, `sm`, `md` by default, `lg`, the shared `ControlSize`) shall publish `data-size` on the field's root, so a stylesheet gives the control the height of that size on the control scale whatever its content (UIC-LABS-3.7). The field's restore and help buttons take the size one step below (`xs` stays `xs`), so they fit beside the control. Every field control built on `Field` takes `size` with the field's props.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-1.11 - Leaving the field

With `commitOnBlur`, a field whose control commits on blur shall commit its value once focus leaves the field (UIC-FIELD-1.9), not when focus moves from the control to the field's own buttons, so Tab from an edited control reaches the restore button (given `showRestoreButton`) and the field stays dirty until focus leaves it. A focused part that unmounts (a restore button once the value is clean) moves focus to the control, so keyboard focus never falls to the page. `commitOnBlur` is the control's choice: it is not one of the props a control takes from its caller (`FieldLayoutProps`). The library's text field, number field, pin input, JSON editor, rich text editor, signature pad (typed name) and color field (typed color) commit this way; the date-time field commits typed dates on leaving too (UIC-DATE-TIME-FIELD-1.3).

Implementation: `src/components/field/field.tsx`, `src/components/field/field-focus.ts`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-focus.test.tsx`, `src/components/code-editor/code-json.test.tsx`, `src/components/rich-text-editor/rich-text-editor.test.tsx`, `src/components/signature-pad/signature-pad.test.tsx`, `src/components/color-field/color-field-entry.test.tsx`, `e2e/text-field.spec.ts`, `e2e/pin-input.spec.ts`, `e2e/number-field.spec.ts`, `e2e/code-json.spec.ts`, `e2e/rich-text-editor.spec.ts`, `e2e/signature-pad.spec.ts`, `e2e/color-field.spec.ts`

### UIC-FIELD-1.12 - Density

`density` shall publish `data-density` on the field's root: `default` keeps room for what the field's states add, and `compact` takes it only while they show, for dense filter, tool and action rows where a field sits beside buttons. The field's parts, names, descriptions, live message region, restore button and its keyboard access, dirty, disabled and validation states and form participation are the same in both; only the room the reference sheet keeps differs. With `default`, the reference sheet keeps a line below the control for the message and sizes the field to a form column, so turning dirty, invalid or pending never moves the control or its neighbours. With `compact`, the field is as wide as its label and control and keeps no message line while the message is empty: a message takes a line below the control, as wide as the field and wrapping within it, so the row may move as it comes and goes. In both, the restore button sits inside the control's frame (UIC-FIELD-4.1) and never moves the control. Every field control built on `Field` takes `density` with the field's props.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`, `src/components/field/field-control.ts`, `labs/reference/field.css`
Verification: `src/components/field/field.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-1.13 - Change layout

`changeLayout` shall publish `data-change-layout` on the field's root, `inline` by default, choosing where a dirty field's control shows the value its edit replaced (`FieldPreviousValue`, UIC-FIELD-9): with `inline` the reference sheet draws it before the current value on the control's row, for dense rows, where the previous value keeps its width up to half the row and is cut past it, so the current value always keeps the rest; with `stacked` it takes its own line above the current value, as wide as the control, so neither value squeezes the other at any width, label layout or size. With `hidden` the control draws no `FieldPreviousValue` at all (it renders nothing, for sighted and assistive readers alike, a multiple select's removed values and their per-value restore buttons included), leaving the dirty state, the field's restore button and the menu's Reset to show and undo the edit. The previous value, the current value and the restore button stay distinct in `inline` and `stacked`: the previous value is struck through in its own frame outside the control's value, a per-value restore button on a previous value (UIC-FIELD-9.2) puts back that one value, and the field's restore button and the menu's Reset (UIC-FIELD-6.1) put back the whole committed value. Only the room the reference sheet gives differs; names, order and behaviour are the same. Every field control built on `Field` takes `changeLayout` with the field's props.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`, `src/components/field/field-control.ts`, `labs/reference/field.css`, `labs/reference/select-field.css`
Verification: `src/components/field/field.test.tsx`, `src/components/select-field/select-field.test.tsx`, `e2e/select-field.spec.ts`

### UIC-FIELD-1.14 - Renders

A `TextField`, `MaskedTextField`, `NumberField`, `BooleanField`, `SelectField`, `DateTimeField`, `RelativeDateField`, `PeriodField`, `TimeZoneField`, `ComboboxField`, `PeoplePicker`, `CascaderField`, `ChoiceGroup`, `SegmentedChoice`, `RatingField`, `ColorField`, `PinInput` or `FileField` whose props, context and state are unchanged shall not render again with its parent, so a keystroke in a form that holds its values in one state renders the edited field alone. A prop that is new on each render of the parent (an inline `onChange` or `validate`, a list or an element written in the parent's markup) renders its field again, and an object or list changed in place does not.

Implementation: `src/components/text-field/text-field.tsx`, `src/components/masked-text-field/masked-text-field.tsx`, `src/components/number-field/number-field.tsx`, `src/components/boolean-field/boolean-field.tsx`, `src/components/select-field/select-field.tsx`, `src/components/date-time-field/date-time-field.tsx`, `src/components/relative-date-field/relative-date-field.tsx`, `src/components/period-field/period-field.tsx`, `src/components/time-zone-field/time-zone-field.tsx`, `src/components/combobox/combobox-field.tsx`, `src/components/people-picker/people-picker.tsx`, `src/components/cascader-field/cascader-field.tsx`, `src/components/choice-group/choice-group.tsx`, `src/components/segmented-choice/segmented-choice.tsx`, `src/components/rating-field/rating-field.tsx`, `src/components/color-field/color-field.tsx`, `src/components/pin-input/pin-input.tsx`, `src/components/file-field/file-field.tsx`
Verification: `src/components/field/field-renders.test.tsx`

## UIC-FIELD-2 - Value and commit

### UIC-FIELD-2.1 - Value

`useFieldState` shall take a controlled `value` with `onChange`, or hold the value itself. An uncontrolled field starts at its `committedValue` when given and otherwise at its `defaultValue`. A field whose caller stops controlling it (`value` turns `undefined`) goes on from the last controlled value, including a deliberate `null`, as [UIC-COMPOSITION-5.1](COMPOSITION.md#uic-composition-51---controllable-values) says, and a development build warns once. `setValue` changes the value and calls `onChange`. Actions and checks read the options of the last committed render: while a transition to new options suspends, the field still shown keeps its own value, callbacks, validators and lock.

Implementation: `src/components/field/field-state.ts`
Verification: `src/components/field/field-state.test.tsx`

### UIC-FIELD-2.2 - Commit

`commit()` shall finish an edit: when the value differs from the committed value it calls `onCommit` with the value and, unless the caller controls `committedValue`, makes it the committed value. A field the caller controls stays dirty until the caller passes the new committed value. An uncontrolled committed value starts at the committed value, the controlled value or the default, whichever is given first. After `setValue` changes a controlled value in the same event, `commit()` commits the value the caller renders once it has rendered (a caller may change the value it was given, or ignore it), so the committed value is always one the field shows. The caller may render it later, in a transition or from a store that answers in a microtask: the commit waits while the field shows a value from before the edit, and commits the answer once it shows. A shown value that is itself an unsaved edit is committed meanwhile, since a caller that refused the last change (a digits filter, a length cap) shows no other answer; a slow caller may therefore get the earlier edit first and the last one once it shows. A late value that differs from it is taken as the answer, tidied by the caller, and committed too; so the next record's value, shown after the caller refused a finished edit, is given back to `onCommit` once. The next edit, a lock, a reset or unmounting ends the wait too.

While the caller controls the value but not `committedValue`, a value that arrives without an edit while the field is not dirty, such as a record that has loaded or another person's change, shall become the committed value without a call of `onCommit`: the field is not dirty, leaving it saves nothing and Escape puts back that value. A value that arrives over an unsaved edit leaves the field dirty, and leaving it saves what it shows: a caller that takes the typed text and tidies it one render later (an effect that trims it, a store that normalizes it) loses no edit, at the cost that a record swapped under an unsaved edit is given back to `onCommit` once. A caller that sets a value of its own and wants it treated as an unsaved edit controls `committedValue`.

Leaving a field that commits on blur does not commit a value `onCommit` has just had again while neither the value nor the caller's `committedValue` has changed since, so a save that is still running starts once; `commit()` itself (Enter) asks for it again, and so does leaving after any edit.

Implementation: `src/components/field/field-state.ts`, `src/components/field/field-commit.ts`
Verification: `src/components/field/field-state.test.tsx`, `src/components/field/field-leave-commit.test.tsx`

### UIC-FIELD-2.3 - Dirty state

A field shall be dirty while its value differs from its committed value by structure (key order and object identity do not count; dates, including those made in another same-origin window, compare by their instant, and all invalid dates are equal; big integers compare by value; null, NaN, positive infinity and negative infinity are distinct values; any other object that is not an array or a plain object, such as a class instance, a `Map`, a `Set` or a `File`, and any function, whatever its source text, is equal only to itself; a value that holds itself is compared up to the point it comes back to, without recursing forever) and publish `data-dirty` on its root. A read-only or disabled field is never dirty.

Values are compared as immutable data: an object or array value is read once, however often it is compared, so a large value costs one walk per change; a value changed in place is not seen as changed. A control may give its own comparison (`useFieldState`'s second argument, a `FieldValueContract`, or `isEqual` in `useFieldControl`'s options), which the field then uses for dirty state, history, actions, commits, external errors and the asynchronous check, so a control with large values, such as a document, compares them by the parts they share instead of walking them whole.

Implementation: `src/components/field/field-state.ts`, `src/components/field/field-value.ts`, `src/utils/is-plain-record.ts`, `src/components/field/field.tsx`
Verification: `src/components/field/field-state.test.tsx`, `src/components/field/field.test.tsx`, `src/components/field/field-value.test.ts`

### UIC-FIELD-2.4 - Locked fields

A read-only or disabled field shall refuse every change: `setValue`, `commit`, restore, clear, set to default, undo and redo do nothing and call no callback. A native form reset is the form's act, not an edit, and resets a locked field too (UIC-FIELD-2.6).

Implementation: `src/components/field/field-state.ts`
Verification: `src/components/field/field-state.test.tsx`

### UIC-FIELD-2.5 - Clear and set to default

`clear()` shall set the `emptyValue` and `setToDefault()` the `defaultValue`, each followed by a commit. `isClearable` holds while the field is not required and has an `emptyValue`, and `canClear` while it is also editable and does not already hold it; `canSetDefault` while it is editable, has a `defaultValue` and does not already hold it. Otherwise the action does nothing.

Implementation: `src/components/field/field-state.ts`
Verification: `src/components/field/field-state.test.tsx`

### UIC-FIELD-2.6 - Native reset

A native reset of the form the field's control belongs to at the time of the reset (or the form around the field) shall reset the field to the value it had when it mounted, as the browser does for its own controls, whatever element the control renders, read-only and disabled fields included. The reset is not an edit: it puts the value back without marking it changed (through `onChange` when it differs), forgets that the field was touched, changed or had its validation revealed and the control's draft issue, so no error shows until the validation mode reveals it again, and makes the mount value the committed value, calling `onCommit` once when that changes (not for a field with `tracksChanges={false}`), so the field is not dirty and a host that saves on commit hears it. The field holds its changes from the moment the reset starts until every listener has seen it, so a building block that resets itself (as React Aria's controls do) waits too. A reset that any listener cancels with `preventDefault`, such as while asking whether to discard edits, changes nothing: the value, `onChange` and the field's other state stay as they were, as do drafts a control shows but has not made a value (a date typed in part, a color's typed text). When several resets occur before the listeners settle, one accepted reset restores the initial value even if a subsequent attempt is cancelled. Any other reset then resets the field once, and puts the initial value back unless the field's own value equality (the `isEqual` of its value contract, as its dirty state, history and commits use) finds the value already there; a custom value, such as a set compared by its members or a value the default comparison cannot read, restores alike. An accepted reset still settles when the field changes form ownership in the same turn. A control moved to another form (its `form` attribute changed, its form replaced) resets with its new owner only. A native form control's own `form` owner decides even when it is null (a `form` attribute naming no form, or a named form removed or renamed): the control then belongs to no form, and a reset of the form around it changes nothing until a form takes the name. Only a control without a native owner, such as a group's root, takes part in the form around the field. A form inside a shadow root, nested ones included, resets its fields alike: a native `reset` does not leave the shadow root, so the field and the shared hook listen at the root of the control's tree (its shadow root, else its document), and an accepted or cancelled reset behaves as in the document. The same holds for the drafts and held state of building blocks that reset themselves through the shared native reset hook (`src/utils/use-native-reset.ts`), which looks up the control's form at each reset: a new owner's reset clears a draft with the value, and an old form's reset clears neither.

Implementation: `src/components/field/field-form.ts`, `src/components/field/field-commit.ts`, `src/utils/use-native-reset.ts`, `labs/src/field.lab.tsx`
Verification: `src/components/pin-input/pin-input.test.tsx`, `src/components/tags-input/tags-input.test.tsx`, `src/components/field/field-form.test.tsx`, `e2e/form.spec.ts`, `src/utils/use-native-reset.test.tsx`

### UIC-FIELD-2.7 - Plain input

A field given `tracksChanges: false` shall be a plain input, as a control embedded in a larger editor or filter is: its committed value is its value, so it is never dirty and shows no Restore, and `commit()` does nothing and never calls `onCommit`. Its value, `onChange`, validation, undo and redo, clear and set to default work as for any field. A caller that embeds a field never mirrors its value into `committedValue` to get this.

Implementation: `src/components/field/field-state.ts`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-state.test.tsx`, `src/components/field/field.test.tsx`

## UIC-FIELD-3 - Validation

### UIC-FIELD-3.1 - Status and message

A field's `validation` shall have a status and, unless valid, a message, decided in this order: a required field with an empty value (nothing, blank text or an empty list, unless the control says what empty is for it, as a choice whose options may have the id `''` does) is `invalid` with the provider string `valueRequired`; an issue of severity `error` from `validate` is `invalid` with its message; while `isPending` the field is `pending` with the provider string `validating`; an issue of severity `warning` is `warning` with its message; otherwise the field is `valid`.

Implementation: `src/components/field/field-state.ts`, `src/components/field/field-validation.ts`, `src/components/field/field-value.ts`, `src/core/strings.ts`
Verification: `src/components/field/field-state.test.tsx`

### UIC-FIELD-3.2 - Validation hooks

`Field` shall publish the status as `data-validation` on its root and show the message in `ui-field__message`, which carries `data-severity` (`error` while invalid, `warning` while warning).

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-3.3 - Validation ARIA

An invalid field's control shall carry `aria-invalid="true"` and `aria-errormessage` naming the message. Whenever a message shows, its id is the last reference of the control's `aria-describedby`, so a warning or pending note describes the control too.

Implementation: `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-3.4 - Announcing messages

The message element shall stay in the document while empty, as a polite atomic live region (`aria-live="polite"`, `aria-atomic="true"`), so assistive technology announces each new message without interrupting typing.

Implementation: `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-3.5 - Several issues

`validate` shall return no issue, one, or a list of them. `state.issues` lists every issue the field shows, errors first, and the message is the first error's (or warning's). An issue may name the validity state it matches in `validity`, as the browser's `ValidityState` names them: a required field left empty gives `valueMissing`, the string rules `tooShort`, `tooLong` and `patternMismatch` (UIC-FIELD-7.4), a number field's range and step rules `rangeUnderflow`, `rangeOverflow` and `stepMismatch`, and external errors `customError`. Every issue a library field reports itself names its validity, so a host's `renderMessage` can word it alike in every field: text that cannot be read or a draft left incomplete is `badInput`, a value before or below its minimum `rangeUnderflow`, after or above its maximum `rangeOverflow`, and a rule with no browser state of its own (an unavailable date, too many dates) `customError`.

Implementation: `src/components/field/field-validation.ts`, `src/components/field/field-state.ts`
Verification: `src/components/field/field-validation.test.tsx`

### UIC-FIELD-3.6 - Rendering the message

`renderMessage(validation, issues)` shall render the content of the message element while it shows a message, so a host can word a message per validity state or list every issue; without it the element shows the message. The element stays the polite live region of UIC-FIELD-3.4.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field.test.tsx`

### UIC-FIELD-3.7 - Validation mode

`validationMode` shall choose when a field shows its validation: `immediate` from the start, `change` once its value changes through the field or focus leaves it, `blur` once focus leaves it, `submit` once its form shows it (`revealValidation()`, which a form calls on submit). Until then `validation` is `valid`, with no message, ARIA or issues except for external errors, owner errors and a check that could not run (UIC-FIELD-3.8, 3.9); once shown it follows the value. `realtimeValidation` is always the current value's validation, shown or not. A field without a mode takes the mode of the nearest form and is otherwise `immediate`.

Implementation: `src/components/field/field-validation.ts`, `src/components/field/field-state.ts`, `src/components/field/field-scope.ts`
Verification: `src/components/field/field-validation.test.tsx`, `src/components/field/field-form.test.tsx`

### UIC-FIELD-3.8 - Asynchronous validation

`validateAsync(value, signal)` shall run once the value has stayed unchanged for `validationDebounce` milliseconds (0 by default), unless the value already has an error. A new `validationDebounce` restarts the wait of a check still pending, which stays pending, and leaves a settled result as it is. The field is `pending` until the current check settles. Its issues then join the field’s. Each value, validator and enabling of the check starts a new attempt, pending until its own check settles: a result counts only for the attempt that asked for it, so a value the field returns to, or an unchanged value under a replacement `validateAsync`, is pending again until checked again, and a superseded or aborted check changes nothing. A newer attempt aborts the older check through `signal`. A new function is a new validator, so a host keeps `validateAsync` stable (defined outside render or memoized). A check runs with the validator of the last committed render.

If the current check throws or rejects, the field reports the localized `validationUnavailable` error with validity `customError`. It blocks submission under the same rules as other errors. A host that can accept unchecked values may catch the failure and return a warning or `null`. The host must still validate submitted values on the server.

After a failed check, `useFieldState` offers `retryValidation()`. The field shows the unavailable-check error immediately, even when the validation mode would hide ordinary issues. This allows recovery when a form disables Save until checks pass. Other issues still follow their original reveal schedule. When the control is editable, a button after the control offers the same action (`ui-field__retry`, named by `retryValidation` from the field label). Pressing it focuses the control and starts a new check of the unchanged value. The action disappears while the check is pending and returns only if the new check also fails.

Implementation: `src/components/field/field-async.ts`, `src/components/field/field-state.ts`, `src/components/field/field-state-validation.ts`, `src/components/field/field.tsx`, `src/components/field/field-parts.tsx`
Verification: `src/components/field/field-async.test.tsx`, `src/components/field/field-state.test.tsx`, `src/components/form/form-validity.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-3.9 - External errors

A field with a `name` shall show the nearest form's `validationErrors` for that name (a message or a list) as errors with the validity `customError`, first among its issues and whatever its validation mode. They clear once the value differs from the value the field had when it first had that name for those errors, so renaming the field shows the new name's errors and never inherits a cleared state from the old one; a new errors object shows them again. When none of its names have an error, the field skips name tracking and needs no extra render to register its name. Removing the object clears prior tracking, so reattaching it shows its errors again. Only the map's own entries count, so a name such as `constructor` or `toString` finds no error unless the map has one under it. `useFieldState`'s `errorSources` (a control's option, not a prop of the controls built on it) names further form names the field submits under, such as a range's ends, each with the part of the value it reads: their errors show the same way and each clears once its own part changes.

Implementation: `src/components/field/field-validation.ts`, `src/components/field/field-state.ts`
Verification: `src/components/field/field-validation.test.tsx`

### UIC-FIELD-3.10 - Native constraint validation

`validationBehavior` (the nearest form's, else `aria`) shall decide whether the browser sees the field's validation. In the `native` behavior, while the value has an error or is being checked, the field gives its control element, when it takes part in constraint validation (an input, a text area), the message as its custom validity, and clears it otherwise, so `checkValidity()` fails and the browser blocks a native submit. An `invalid` event at the control shows the field's validation; inside a form the field prevents the browser's own message. An `invalid` event inside a field nested in it (in its description, decoration or a custom control) is that field's alone. In the `aria` behavior the field leaves the control's validity alone.

Implementation: `src/components/field/field-form.ts`, `src/components/field/field-root.ts`, `src/components/field/field-state.ts`
Verification: `src/components/field/field-form.test.tsx`

### UIC-FIELD-3.11 - Draft issues

A control that shows something that has not become the value, such as a date typed in part or text that is no color, shall report it with `FieldState.setDraftIssue(issue)`, and `null` once what it shows is the value again. The draft issue comes first in the field's validation, shown as the validation mode allows (UIC-FIELD-3.7), and blocks the form like any error, while the value stays the last one accepted. A report that repeats the current issue changes nothing.

Implementation: `src/components/field/field-state.ts`
Verification: `src/components/field/field-state.test.tsx`

### UIC-FIELD-3.12 - Revealed before focus

When its form moves focus to a field (a blocked submit, `validate()`, a blocker's or a problem's `focus()`, or the first `invalid` event of a blocked native submit), the field shall first call its scope's `reveal`, applying the updates it makes at once, so a container that hides the field (a collapsed disclosure, a filter) shows it before the control takes focus. A container that can hide its content gives the fields inside a scope through `useRevealScope`, whose `reveal` runs the enclosing scope's first.

Implementation: `src/components/field/field-scope.ts`, `src/components/field/field-form.ts`, `src/components/form/form.tsx`
Verification: `src/components/property-panel/property-section.test.tsx`

### UIC-FIELD-3.13 - Message display

`messageDisplay` shall publish `data-message-display` on the field's root, `inline` by default. With `inline` the message shows in its region below the control (UIC-FIELD-3.1). With `tooltip` the message region stays in the document, describing the control and announcing changes as before (UIC-FIELD-3.3, UIC-FIELD-3.4), and the reference sheet hides it visually and keeps no room for it, so a message coming, changing or going never moves the field or its neighbours, unlike `compact` density, which takes a line while a message shows. The field shows the same content (`renderMessage`'s, every issue included) in a tooltip against its control (`ui-field__message-tooltip`, a `ui-tooltip` with the message's `data-severity`), hidden from assistive technology since the region already describes the control, while the field has a message and focus is in it (a tap on touch focuses the control) or a mouse or pen rests on it, staying a moment after the pointer leaves. Escape hides it until focus or the pointer enters the field again or the message changes. The invalid state, its ARIA, validation modes, submit validation and asynchronous validation are the same in both. Every field control built on `Field` takes `messageDisplay` with the field's props.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-message-tooltip.tsx`, `src/components/field/field-behaviour.tsx`, `labs/reference/field.css`, `labs/reference/base.css`
Verification: `src/components/field/field-message-tooltip.test.tsx`, `e2e/field.spec.ts`

## UIC-FIELD-4 - Restore

### UIC-FIELD-4.1 - Restoring a field

With `showRestoreButton`, a dirty field shall show a `FieldRestoreButton` after its control, inside the control slot (`ui-field__control`), named from its label (`Restore <label>`), which is the next tab stop after the control (UIC-FIELD-1.11). Such a field publishes `data-restore-button` on its root. A control whose frame is not its whole slot takes the button into its frame with `FieldRestorePlace`, which renders the field's button where it stands, and the field then draws none after the control: a select places it in its trigger's frame after the trigger, a date-time field in its group before the calendar or time step buttons, and a text field with adornments in its group before the end adornment. The button never takes the props a control gives its own buttons, so pressing it never opens the control's list or calendar. The reference and shadcn/ui stylesheets draw the button inside the end of the control's frame, before the control's own end buttons (a select's chevron, a combobox's clear and chevron buttons, a number field's steppers, a date's calendar button), and give the control's text room for it only while it shows, so a control that fills its slot keeps its width whether the field is clean or dirty, at any field width, and no empty place is kept beside a clean field; a control that takes its content's width keeps the button's room inside its frame whenever the field draws restore buttons. A control without a frame (a checkbox, a switch, a group of choices, a slider) keeps its own size and the button follows it. Pressing it puts the committed value back. A pointer press leaves focus on the control; a keyboard press moves focus to the control before the button leaves. Without `showRestoreButton`, the default, a field draws no restore button, neither after its control nor in the previous-value markers its control draws (UIC-FIELD-9.2): it still shows that it is dirty. The undo chords and Reset in `FieldMenus` still put values back.

Implementation: `src/components/field/field.tsx`, `src/components/field/field-restore-button.tsx`, `src/components/field/field-restore-place.tsx`, `src/components/select-field/select-trigger.tsx`, `src/components/date-time-field/date-time-pickers.tsx`, `src/components/text-field/text-field-parts.tsx`, `labs/reference/field.css`
Verification: `src/components/field/field.test.tsx`, `src/components/select-field/select-field.test.tsx`, `src/components/date-time-field/date-time-field.test.tsx`, `src/components/text-field/text-field.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-4.2 - Restore button

`FieldRestoreButton` shall be a `Button` with the `restore` glyph named by the provider string `restoreValue` from its `label`, whose pointer press does not move focus. It takes the `Button` props (`onPress`, `isDisabled`, `size`, `className`, `data-*`) and works from the keyboard like any button.

Implementation: `src/components/field/field-restore-button.tsx`, `src/core/strings.ts`
Verification: `src/components/field/field-restore-button.test.tsx`

## UIC-FIELD-5 - Undo and redo

### UIC-FIELD-5.1 - History

`useFieldState` shall record every distinct value the field shows, from edits, actions and controlled changes alike (`undefined` included), keeping the last 100 and, of text values, at most 2,000,000 characters in all: past that the oldest entries go first, and the newest always stays, so per-character undo of a long text holds a bounded amount of memory. A control that keeps the history of its values itself (`hasOwnHistory`, as the rich text editor does, UIC-RICH-TEXT-EDITOR-3.4) gets a field that records none: `canUndo` and `canRedo` stay false and `undo` and `redo` do nothing until the control puts its own history in their place. `undo()` and `redo()` step back and forward through them, each followed by a commit; a new value after an undo drops the values that could be redone. `canUndo` and `canRedo` tell whether a step is possible; a read-only or disabled field has none.

Implementation: `src/components/field/field-state.ts`, `src/components/field/field-history.ts`
Verification: `src/components/field/field-history.test.ts`, `src/components/field/field-state.test.tsx`

### UIC-FIELD-5.2 - Shortcuts

Ctrl+Z or Cmd+Z pressed inside a field shall undo that field, and Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y redo it, preventing the browser's default. On a layout whose letters are not Latin, the key in the letter's place on a US layout counts (`readCommandKey`, [UIC-SHORTCUT-1.8](SHORTCUT.md)), so Control with `я` on the Z key undoes. The step leaves the caret at the end of the text it changed, where the reader goes on editing, not at the end of the value (a control that holds no caret, such as an `email` input, keeps none). Only the field holding focus changes: a chord pressed in a field nested inside another (in its description, decoration or a custom control) is the inner field's alone, and with nothing to undo there it is left to the browser, not applied to the outer field. A chord with nothing to undo or redo, one already handled, one pressed in a menu the field opened, or one that belongs to an input method composition (`isComposing`, or key code 229) is left alone.

Implementation: `src/components/field/field-undo.ts`, `src/components/field/field-root.ts`, `src/components/field/field.tsx`
Verification: `src/components/field/field-undo.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-5.3 - Undo registry

Each mounted field shall register its undo on its root element. `getFieldUndo(element)` returns the undo of the nearest field at or above `element` (`canUndo`, `canRedo`, `undo()`, `redo()`), or `null` outside any field, so a host's shortcut handler passes the focused element and changes only that field. No event reaches the other fields. A field registers once for its life: `getFieldUndo` returns the same object across its renders, which always reads its latest history.

Implementation: `src/components/field/field-undo.ts`, `src/components/field/field-root.ts`, `src/components/field/field.tsx`
Verification: `src/components/field/field-undo.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-5.4 - Removing a registration

An unmounted field's registration shall be gone, and removing an earlier registration of an element shall leave a later registration of the same element in place.

Implementation: `src/components/field/field-undo.ts`
Verification: `src/components/field/field-undo.test.tsx`

## UIC-FIELD-6 - Field menu

### UIC-FIELD-6.1 - Entries

Fields shall leave the browser's context menu available by default. `FieldMenus`, imported from `@flamboyantengineer/ui-components/field/menus`, enables field menus for every field inside it without adding a DOM element. Each field owns its actions, focus and restore entries. The nearest `FieldMenus` supplies `menu`, `menuIcons` and `onMenuAction` together. These options belong to `FieldMenus` alone. This entry also exports `FieldMenusProps`, `FieldMenuEntry`, `FieldMenuAction`, `FieldMenuIcons` and `defaultFieldMenu`.

`menu` shall list the field menu's entries in the caller's order: the built-in actions by name, `clear` (provider string `clear`, `close` glyph), `reset` (`resetValue`, `restore` glyph), `set-default` (`setDefault`, `refresh` glyph) and `help` (`help`, `help` glyph), and any `Menu` entry. Without a `menu` prop, `FieldMenus` lists `defaultFieldMenu`, Clear then Reset. Reset puts back the last committed (saved) value, as the restore button does; Set to default puts back the `defaultValue`, a different value once the field has been saved; Clear sets the `emptyValue`. A host adds Set to default, Help or its own entries by listing them, the built-ins it keeps included.

Implementation: `src/components/field/menus/index.ts`, `src/components/field/field.tsx`, `src/components/field/field-menu-context.ts`, `src/components/field/field-menu-entries.ts`, `src/components/field/field-menu.tsx`, `src/core/strings.ts`
Verification: `src/components/field/field-menu.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-6.2 - Availability

Clear shall be left out of a field that can never be cleared (`isClearable` false: required, or with no `emptyValue`) and disabled while it cannot be cleared now; Reset shall be disabled unless the field is dirty, which also covers read-only, disabled and pending fields; Set to default shall be disabled unless the field can be set to its default (UIC-FIELD-2.5); Help is always enabled. A field whose menu has no entries leaves the browser's context menu alone and renders no element beside its root. There is no menu button: the menu is the field's context menu.

Implementation: `src/components/field/field-menu.tsx`, `src/components/field/field.tsx`
Verification: `src/components/field/field-menu.test.tsx`

### UIC-FIELD-6.3 - Opening

The field menu shall open as the field's context menu: a secondary click, long touch, Shift+F10 or the Context Menu key anywhere in the field: its label, the space around its parts, its adornments and buttons, and its control, the text of a text input, text area or editable content included (the field's target sets `opensInsideText`). Opening it from the control's text keeps the caret and selection, does not commit an unfinished draft, and returns focus to the control on close. A field inside another field's target opens only its own menu. It is named by the provider string `fieldActions` from the label (`<label> actions`). A field mounts its menu only once the menu first opens, so a field that is never asked for it renders no menu.

Implementation: `src/components/field/field-menu.tsx`, `src/components/field/field.tsx`, `src/core/strings.ts`
Verification: `src/components/field/field-menu.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-6.4 - Actions

Choosing Clear, Reset or Set to default shall move focus to the field's control and apply the action to the field state, so focus stays with the field whichever way the menu opened. Only the built-in strings `'clear'`, `'reset'` and `'set-default'` change the field value. A caller's item with the same id, including an item inside a section or submenu, runs only its own action. This also applies to ids matching generated restore entries and control-specific actions. The `help` alias follows UIC-FIELD-6.5. `onMenuAction` receives the original key of a built-in or custom item after it runs. When a custom item and built-in share a key, use the item's own `onAction` to respond to that item alone.

Implementation: `src/components/field/field-menu.tsx`, `src/components/field/field-menu-entries.ts`
Verification: `src/components/field/field-menu.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-6.5 - Help

Inside `FieldMenus`, while the field has `help` (content that renders something), its menu shall offer Help once: the menu the caller lists, `defaultFieldMenu` or an empty one, gains `help` at its end unless it already lists `help` or an available action of its own with the id `help`, which then acts as Help even inside a section or submenu. A structural, disabled or pending item with that id leaves Help available. A field without help adds nothing, and a `help` it lists only reports to `onMenuAction`. Choosing Help, by pointer or keyboard, closes the menu and shows the help in a tooltip (`ui-field__help-tooltip`, an info `AnchoredTooltip` shown visually only, since the help already describes the button or the control): above the help button, or below the control without one. The focus the menu gives back to the control keeps it open; Escape (which then goes no further, so it reverts nothing), any other key, a press anywhere, focus leaving the field, the field becoming disabled or the help going away hides it, and new help shows in it while open. Read-only fields offer Help like any other; a disabled field has no menu. Every field control built on `Field` inherits this.

Implementation: `src/components/field/field-menu.tsx`, `src/components/field/field-help.tsx`, `src/components/field/field-behaviour.tsx`
Verification: `src/components/field/field-menu.test.tsx`, `e2e/field.spec.ts`

### UIC-FIELD-6.6 - Action icons

`menuIcons` shall set the icons of the built-in actions by name (`clear`, `reset`, `set-default`, `help`), as [UIC-MENU-6.1](MENU.md#uic-menu-61---action-icon-maps) describes: an icon replaces the action's glyph, `null` draws the action without one, and an action left out keeps its glyph. The actions' labels, availability, behaviour, focus return and reports to `onMenuAction` stay the same. Entries the caller lists take their own `icon`. The nearest `FieldMenus` supplies these icons for every field control inside it.

Implementation: `src/components/field/field-menu.tsx`, `src/components/field/field-menu-entries.ts`
Verification: `src/components/field/field-menu.test.tsx`

### UIC-FIELD-6.7 - Restoring one value

Each previous-value marker inside a field that can put its one value back (a `FieldPreviousValue` with `onRestore`, such as a removed chip of a multiple select or a removed file) shall add an entry `Restore <label>` (provider string `restoreValue`, from `restoreLabel` or the marker's text: string `children` name it as given, so a marker named by its own text keeps its entry while `changeLayout="hidden"` draws no marker; other content is named by the text it renders and, as a hidden marker renders none, needs `restoreLabel` there) to the field menu, right after Reset, in the order the markers mounted, whether or not the field draws restore buttons (`showRestoreButton`) or shows the markers (`changeLayout`). Choosing one puts that value back as the marker's restore button does; it is disabled while the marker's restore is, or the field is read-only or disabled, and leaves with its marker. Only a menu that lists the built-in `'reset'` offers these entries. These entries are the field's own: `onMenuAction` does not receive them.

Implementation: `src/components/field/field-restore-entries.ts`, `src/components/field/field-previous-value.tsx`, `src/components/field/field-menu.tsx`, `src/components/field/field.tsx`
Verification: `src/components/select-field/select-chips.test.tsx`

## UIC-FIELD-7 - String rules

### UIC-FIELD-7.1 - Length

`validateString(value, rules, messages)` shall return an error with the provider string `tooShort` for a text shorter than `minLength` and `tooLong` for one longer than `maxLength`, counting characters (code points).

Implementation: `src/components/field/string-rules.ts`, `src/core/strings.ts`
Verification: `src/components/field/string-rules.test.ts`

### UIC-FIELD-7.2 - Format

A text that does not match `pattern` as a whole shall get an error with the provider string `patternMismatch`. The match spans the whole checked text whatever the pattern's flags: with `m`, `^` and `$` inside the pattern still match at line breaks, but one matching line does not pass the text. Checking never reads or changes the pattern's `lastIndex`, so `g` and `y` patterns give the same result each time.

Implementation: `src/components/field/string-rules.ts`
Verification: `src/components/field/string-rules.test.ts`

### UIC-FIELD-7.3 - Trimming and empty text

With `trim`, the rules shall check the text without its leading and trailing whitespace. An empty text passes every rule and the function returns `null`; requiring a value is the field's `isRequired`.

Implementation: `src/components/field/string-rules.ts`
Verification: `src/components/field/string-rules.test.ts`

### UIC-FIELD-7.4 - Counting and naming

`getLength` shall count a text's length for `minLength` and `maxLength`, in place of code points (`countCodePoints`), so a grapheme counter counts a combined emoji once. Each error names its rule in `validity`: `tooShort`, `tooLong` or `patternMismatch`.

Implementation: `src/components/field/string-rules.ts`
Verification: `src/components/field/string-rules.test.ts`

## UIC-FIELD-8 - Field controls

### UIC-FIELD-8.1 - Control props

Every field control shall take the field's props through one type, `FieldInputProps<T>`: the `useFieldState` options (value, default, committed and empty values, `onChange`, `onCommit`, `validate`, `validateAsync`, `validationDebounce`, `validationMode`, `validationBehavior`, `name`, `isRequired`, `isReadOnly`, `isDisabled`, `isPending`) and the `Field` props but its state and render function (label, layout, description, help, `showHelpButton`, decoration, `renderMessage`, `className`, `id` and caller `data-*`). `useFieldControl(props, options)` shall split a control's props into the field state, the props for `Field` and the control's own props. A field with no value, committed value or default starts at the control's `initialValue`, which is then also its default; a field with no `emptyValue` clears to the control's `emptyValue`; the control's `check` runs before the caller's `validate`, and its error wins; the control's `isEqual` and `hasOwnHistory` go to the field state (UIC-FIELD-2.3, UIC-FIELD-5.1). The form `name` goes to both the field state (UIC-FIELD-3.9) and the control's own props, so the control still submits under it.

Implementation: `src/components/field/field-control.ts`
Verification: `src/components/field/field-control.test.tsx`

### UIC-FIELD-8.2 - Control props in the prop vocabulary

`toAriaControlProps(control)` shall give a control built on a building block the field's id, `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-errormessage`, and its states in the library's prop vocabulary as `isInvalid`, `isRequired`, `isReadOnly` and `isDisabled`, with `validationBehavior="aria"` so the field alone validates and the control only reports the status.

Every control built on a building block shall take these props from `toAriaControlProps` (all of them, or the part its building block takes) and add only what the building block cannot take, rather than mapping the field's control props itself: TextField, NumberField, SelectField (its list trigger and its tree trigger, which add only the composite `aria-labelledby` naming the label and the value), ChoiceGroup, ColorField (its trigger likewise), DateTimeField, RelativeDateField, BooleanField, NumberField (also its slider display), CodeEditor, FileField (whose command takes the control id, so the field's label names it) and PinInput (whose group takes them, while its cells, plain inputs, take the field's native attributes).

Implementation: `src/components/field/field-control.ts`, `src/components/field/aria-control-props.ts`
Verification: `src/components/field/field-control.test.tsx`

### UIC-FIELD-8.3 - Text input props

Every text control shall take the native text-entry attributes of its input through one type, `FieldTextInputProps`: `placeholder` (shown while the control is empty), `autoComplete` (the browser's autofill hint), `inputMode` (`FieldInputMode`: the virtual keyboard to show), `spellCheck` (a boolean; the browser's choice when left out), `enterKeyHint` (`FieldEnterKeyHint`: the label of the virtual keyboard's Enter key) and `autoFocus` (focus the control when it mounts). The control hands them to its input as native attributes, and `spellCheck` becomes the `spellcheck` attribute only when given. Length and format rules stay the field's string rules (UIC-FIELD-7).

The text controls take them as follows; a control that takes a part names it with a documented `Pick<FieldTextInputProps, ...>` and declares none of them itself:

| Control                                 | Takes                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `TextField`, `SearchField`, `TagsInput` | all of them                                                                           |
| `NumberField`                           | `placeholder`, `autoComplete`, `enterKeyHint` (its keyboard follows its format)       |
| `PinInput`                              | `placeholder`, `autoComplete` (on the first cell only), `enterKeyHint`                |
| `CodeEditor`                            | `placeholder`, `enterKeyHint` (autofill, spelling and the keyboard stay off for code) |
| `RelativeDateField`, `SelectField`      | `placeholder` (the trigger's text while there is no value)                            |
| `ColorField`                            | all but `autoFocus`, on the typed input; `placeholder` is also the trigger's text     |

`autoFocus` belongs to `Field`, so every field control takes it: the field focuses its control once when it mounts (inside a `Drawer`, once the panel has slid in, without scrolling, [UIC-DRAWER-3.1](DRAWER.md#uic-drawer-31---focus-and-blocking-the-page)), or, when the control is a group, its chosen option (a checked radio or segment) or a grid's focused cell (a calendar's focused day, not its month buttons) else its first focusable element, such as date segments or pin cells. The restore button returns focus the same way. The field reads the element focused before it mounts from the document of its portal container (UIC-PORTAL-1.7), the script's own without one, so a field rendered into a frame or popup window compares focus within that window.

Implementation: `src/components/field/field-control.ts`, `src/components/field/field.tsx`, `src/components/text-field/text-field.tsx`, `src/components/search-field/search-field.tsx`, `src/components/number-field/number-field.tsx`, `src/components/pin-input/pin-input.tsx`, `src/components/tags-input/tags-input.tsx`, `src/components/code-editor/code-area.tsx`, `src/components/relative-date-field/relative-date-field.tsx`, `src/components/select-field/select-field.tsx`, `src/components/select-field/select-tree-field.tsx`, `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-entry.tsx`
Verification: `src/components/text-field/text-field.test.tsx`, `src/components/search-field/search-field.test.tsx`, `src/components/field/field-text-input.test.tsx`

### UIC-FIELD-8.4 - Form value

A field control whose own input does not submit its value shall submit it through one shared part, `FieldFormValue`: hidden inputs under the field's `name`, holding one value (`null` or `undefined` submit an empty string) or one input per value of a list (an empty list submits nothing). Without a `name` it renders nothing, and a disabled field submits nothing. TextField (with `displayValue`), NumberField's radix input, PinInput, TagsInput, FileField, DateTimeField, RelativeDateField, ColorField, SelectField (list and tree), Combobox, SegmentedChoice, SignaturePad, RichTextEditor and every BooleanField variant submit through it, and ChoiceGroup submits its selected disabled choices through it.

Implementation: `src/components/field/field-form-value.tsx`
Verification: `src/components/field/field-form-value.test.tsx`

### UIC-FIELD-8.5 - Explicit form association

Every field control shall take `form`, the id of a native `<form>`, and give it as the `form` attribute to every native input it submits or validates with: its own input, each hidden `FieldFormValue` input (one per repeated value, as for TagsInput, MultiDateField and multiple SelectField), both endpoints of a range (NumberField's inputs and slider thumbs, DateTimeField's `startName` and `endName`), radio and checkbox groups (RatingField, ChoiceGroup), CodeEditor's text area and MaskedTextField's raw value. The field then takes part in that form wherever it sits: its form data, its native reset (which puts the field's initial value back) and its native validity. The id is resolved as the browser resolves the attribute, in the field's document or shadow root: a changed id moves the field to the new form, and an id that names no form leaves it in none, never in the form around it. A disabled field submits nothing. `Combobox`, `SegmentedChoice`, `Switch` and `FileUpload` take `form` for their inputs too.

Explicit association changes native ownership only: the field still takes its library form's validation behavior, submit validation, disabled state and server errors (by `name`) from the React tree it renders in, and a `FormBoundary` (an overlay's) still ends those for it. Association across shadow roots or documents is not supported, as natively.

Implementation: `src/components/field/field-form-owner.ts`, `src/components/field/field.tsx`, `src/components/field/field-form.ts`, `src/components/field/field-form-value.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-form-association.test.tsx`, `e2e/field.spec.ts`

## UIC-FIELD-9 - Previous values

### UIC-FIELD-9.1 - Marker

`FieldPreviousValue` shall mark a value the edit replaced or removed, so a control can show it beside the current value: a `<span>` (`ui-field-previous-value`) holding the value content (text, or an icon and its label) in a `<del>` element (`ui-field-previous-value__value`), which the reference sheet strikes through. The value stays readable to assistive technology. It appends the caller's `className` and forwards caller `data-*` attributes and `id`.

Implementation: `src/components/field/field-previous-value.tsx`, `labs/reference/field.css`
Verification: `src/components/field/field-previous-value.test.tsx`

### UIC-FIELD-9.2 - Restoring a previous value

With `onRestore`, the marker shall end with a `FieldRestoreButton` named from `restoreLabel` (or the text content the value renders, plain text or not; content with no text and no `restoreLabel` draws no button) that calls `onRestore` once per press, keeps pointer focus where it was and is disabled while `isDisabled`. Without `onRestore`, or inside a field without `showRestoreButton`, the marker only shows the value.

Implementation: `src/components/field/field-previous-value.tsx`
Verification: `src/components/field/field-previous-value.test.tsx`

## UIC-FIELD-10 - Fieldset

### UIC-FIELD-10.1 - Legend and group

`Fieldset` shall render a native `<fieldset>` (`ui-fieldset`) around its children, with `legend` in a `<legend>` (`ui-fieldset__legend`) that names the group. It appends the caller's `className` and forwards caller `data-*` attributes, `id` and the native fieldset props (`name`, `form`, `aria-*`). A `legend` that renders nothing (`null`, `undefined`, a boolean or an empty string) draws no `<legend>`; `0` draws one.

Implementation: `src/components/field/fieldset.tsx`, `labs/reference/field.css`
Verification: `src/components/field/fieldset.test.tsx`, `e2e/form.spec.ts`

### UIC-FIELD-10.2 - Shared disabled state

`isDisabled` shall disable the fieldset natively, which disables its native controls, so that a press on a button it disables opens nothing, publish `data-disabled` and disable every field inside through the field scope: their state refuses every change (UIC-FIELD-2.4), their controls are disabled and they never block a form's submit. A fieldset inside a disabled one publishes `data-disabled` too. Library controls outside the field base (`Checkbox`, `Switch`, `SegmentedChoice`, `Combobox`, `SearchField`, `InlineEdit`, `GridSizePicker` and `ColorSwatchPicker` items) resolve their disabled state the same way (`useScopedDisabled`): inside a disabled fieldset, form or property panel they publish `data-disabled` and refuse presses, picks and edits. So do the composites that hold a value in rows, tags and buttons, which the native attribute does not reach or, in a panel, does not exist for: `TransferList` disables its rows, filters and buttons, every `Tag` of a `TagGroup` is a disabled tag, `FilterBar` and `ConditionBuilder` disable their buttons and menus, `FileUpload` its command, drop zone and remove buttons, `CharacterGrid` its search and cells, `StepListEditor` its fields, handles, menus and add button, `InlineTextField` disables its input, `FormLayoutDesigner` refuses edits as by its own `isDisabled`, `Questionnaire` disables its questions and Submit, and `MessageComposer`, `RichMessageComposer` and `CommentComposer` are disabled as by their own `isDisabled`.

The library cannot see a host's own `<fieldset disabled>`: it disables the native controls inside, while the parts of library controls that are not native keep answering the pointer and keys. Locking a group that way is not supported; use `Fieldset`, or the `isDisabled` of each control.

The scope's `isReadOnly` (a read-only [property panel](PROPERTY-PANEL.md#uic-property-panel-15---disabled-and-read-only-panel)) reaches the same controls, `Select` and `FacetList` (`useScopedReadOnly`): they keep their value, report no change and publish `data-readonly`. It reaches the composites too, whose content stays readable while every way to edit it is gone or disabled; a composer, which has nothing to read, is disabled. Those with an `isReadOnly` of their own take the scope's while it is not given, so an explicit `isReadOnly={false}` keeps one usable that only changes what is shown; the library's own list searches and view switches do that. A composite gives its `isReadOnly` to the fields inside it. A container may also be paused for a moment (`isPaused`, a wizard's step while its check runs): fields and composites read that as read-only, and an upload keeps its layout and holds its files (UIC-FILE-UPLOAD-1.8). A checkbox that picks a list row, card or tree row (`slot="selection"`) is no value of the container and follows its list.

Implementation: `src/components/field/fieldset.tsx`, `src/components/field/field-scope.ts`, `src/components/field/field-state.ts`, `src/components/checkbox/checkbox.tsx`, `src/components/switch/switch.tsx`, `src/components/segmented-choice/segmented-choice.tsx`, `src/components/combobox/combobox.tsx`, `src/components/search-field/search-field.tsx`, `src/components/inline-edit/inline-edit.tsx`, `src/components/grid-size-picker/grid-size-picker.tsx`, `src/components/color-swatch/color-swatch-picker.tsx`, `src/components/transfer-list/transfer-list.tsx`, `src/components/tag-group/tag-group.tsx`, `src/components/filter-bar/filter-bar.tsx`, `src/components/condition-builder/condition-builder.tsx`, `src/components/file-upload/file-upload.tsx`, `src/components/character-grid/character-grid.tsx`, `src/components/step-list-editor/step-list-editor.tsx`, `src/components/inline-text-field/inline-text-field.tsx`, `src/components/form-layout/form-layout-designer.tsx`, `src/components/questionnaire/questionnaire.tsx`, `src/components/message-composer/message-composer.tsx`, `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/comment-composer/comment-composer.tsx`
Verification: `src/components/field/fieldset.test.tsx`, `src/components/field/field-scope.test.tsx`, `src/components/field/field-validation.test.tsx`, `e2e/form.spec.ts`

## UIC-FIELD-11 - Pickers

### UIC-FIELD-11.1 - Picker vocabulary

The pickers built on fields (`Combobox`, `SelectField` and `PeoplePicker` on the combobox) shall share one option model, one remote loader and one way to draw an option and an empty list. An option (`PickerOption`) has an `id`, a `label`, an optional `description`, `icon`, `shortcut` ([UIC-FIELD-11.2](#uic-field-112---option-shortcuts)), `tooltip` ([UIC-FIELD-11.3](#uic-field-113---option-hints)) and `isDisabled`; a section (`PickerSection`) has an `id`, an optional `label` heading it, and `options`. A remote loader (`RemoteLoader`) takes the query, an abort signal and, for a next page, the cursor, and returns the results or a page (`RemotePage`, `{ items, cursor }`). An option row draws the option's icon, label and description in the picker's own `option`, `option-icon`, `option-label` and `option-description` slots, or the caller's `renderOption` content. An empty list shows the provider's `loading` while searching, `searchFailed` after a failure, `typeToSearch` while the text is too short, else the caller's empty state or `noResults`.

Implementation: `src/components/field/field-picker.tsx`, `src/components/field/field-picker-items.ts`, `src/utils/use-remote-search.ts`
Verification: `src/components/field/field-picker.test.tsx`

### UIC-FIELD-11.2 - Option shortcuts

An option's optional `shortcut`, a chord or key sequence in the `Shortcut` format ([SHORTCUT.md](SHORTCUT.md)), shall be drawn as a `Shortcut` in the picker's `option-shortcut` slot after the description, at the row's trailing edge, in `SelectField`, `Combobox` and the pickers built on it, and `CascaderField`. Its readable words join the option's accessible name after the description, as a menu item's do; its `textValue` stays the label, so typing and filtering still match the label. It is display only: the picker binds no key, and the host handles the shortcut itself.

Implementation: `src/components/field/field-picker.tsx`, `src/components/field/field-picker-items.ts`, `src/components/cascader-field/cascader-panels.tsx`
Verification: `src/components/field/field-picker.test.tsx`, `src/components/cascader-field/cascader-field.test.tsx`, `e2e/select-field.spec.ts`

### UIC-FIELD-11.3 - Option hints

An option's optional `tooltip` shall show as a non-interactive hint beside its row, on the row's end side (flipping when it does not fit), in `SelectField`, `Combobox` and the pickers built on it: after the tooltip delay while the row is hovered, at once while the row has keyboard focus, and it closes when the row is left or loses focus. While shown it describes the row (`aria-describedby`). An option without one shows no hint, and a `CascaderField` option takes none. It uses the tooltip's hooks (`ui-tooltip`); the row gains no slot.

Implementation: `src/components/field/field-picker.tsx`, `src/components/field/field-picker-tooltip.tsx`, `src/components/field/field-picker-items.ts`
Verification: `src/components/select-field/select-option-tooltip.test.tsx`, `e2e/select-field.spec.ts`

### UIC-FIELD-11.4 - Option swatches

An option's optional `swatch`, a hex, `rgb()`, `hsl()` or `hsb()` color string, shall be drawn as a decorative swatch in the picker's `option-swatch` slot, which carries the color in `--ui-option-swatch-color` for the stylesheet to fill, as a [Color Swatch](COLOR-SWATCH.md) does, after the icon and before the label, in `SelectField`, `Combobox` and the pickers built on it, and `CascaderField`, and in a single select's trigger beside the chosen value (`value-swatch`). The swatch is hidden from assistive technology: the label names the color. A color the swatch cannot draw, or none, draws nothing.

Implementation: `src/components/field/field-picker.tsx`, `src/components/field/field-picker-items.ts`, `src/components/select-field/select-trigger.tsx`
Verification: `src/components/field/field-picker-swatch.test.tsx`

## UIC-FIELD-12 - External form controllers

### UIC-FIELD-12.1 - Leaving the field

`onLeave` shall be called once focus leaves the field (UIC-FIELD-1.11): its control, its buttons and the popovers they open, after the field has committed (with `commitOnBlur`) and marked itself touched. Focus moving between a compound control's parts (a date range's segments, its calendar button) or to the field's restore and help buttons never calls it, so an external form controller marks the field touched once, as for a native blur. Every field control built on `Field` takes `onLeave` with the field's props.

Implementation: `src/components/field/field-behaviour.tsx`, `src/components/field/field.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-owner.test.tsx`

### UIC-FIELD-12.2 - Control handle

`controlRef` shall receive a `FieldControlHandle` whose `focus()` opens what hides the field first, as a form's focus does (UIC-FIELD-3.12), then focuses its control: the control element, or for a group its chosen option or first focusable element, such as a date range's first segment. An external form controller that focuses its first invalid field through a ref (React Hook Form's `field.ref`) can pass that ref, whatever element the control renders. Every field control built on `Field` takes `controlRef` with the field's props.

Implementation: `src/components/field/field-form.ts`, `src/components/field/field-behaviour.tsx`, `src/components/field/field.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-owner.test.tsx`

### UIC-FIELD-12.3 - Owner errors

`errorMessage` shall show an error the field's owner reports, such as an external form controller's: the first issue after a draft issue, with the validity `customError`, shown whatever the validation mode, with the invalid state and ARIA of UIC-FIELD-3.1 to UIC-FIELD-3.4, until the owner passes none or an empty string.

Implementation: `src/components/field/field-state-validation.ts`, `src/components/field/field-state.ts`, `src/components/field/field-control.ts`
Verification: `src/components/field/field-owner.test.tsx`

### UIC-FIELD-12.4 - React Hook Form recipe

The library shall document and test an integration with an external form controller, React Hook Form's `useController`, without a dependency on it, casts or synthetic DOM events ([docs/FORM-CONTROLLERS.md](../docs/FORM-CONTROLLERS.md)). One layer owns each concern: the controller owns the values, their defaults (including asynchronous ones) and reset, dirty and touched state, validation and the submit; a field it owns takes `value` and `onChange` (which receive values, not events), `onLeave` as its blur, `controlRef` as its ref, `errorMessage` from the field's error, `tracksChanges: false` (UIC-FIELD-2.7), so the field marks no changes of its own, and `validationMode: 'submit'`, so its own checks, such as `isRequired`, which still marks it required, wait for a library `Form`'s submit, which a controller's form never makes and must not be wrapped in. Each error therefore shows once and only the controller blocks the submit. The recipe covers `TextField`, `NumberField`, `SelectField` and `DateTimeField` in a date range mode: typed values, defaults that load later, reset, validation errors, touched once focus leaves the whole range, and focus moved to the first invalid field on a refused submit.

Implementation: `labs/src/field-controller-cases.tsx`, `docs/FORM-CONTROLLERS.md`
Verification: `test/field-controller.test.tsx`, `e2e/field-controller.spec.ts`

## Hooks

| Hook                             | Kind      | Values                                                                                | Description                                                      |
| -------------------------------- | --------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `ui-field`                       | root      | `field`                                                                               | The field's `<div>`.                                             |
| `ui-field__label`                | slot      | `field-label`                                                                         | The `<label>`; the `control-only` layout draws none.             |
| `ui-field__required`             | slot      |                                                                                       | The asterisk of a required field, inside the label.              |
| `ui-field__colon`                | slot      |                                                                                       | The colon of the `label-colon-control` layout, inside the label. |
| `ui-field__control`              | slot      |                                                                                       | Holds the control.                                               |
| `ui-field__retry`                | slot      |                                                                                       | Retries an unavailable check (also `ui-button`).                 |
| `ui-field__help`                 | slot      |                                                                                       | The help button (also `ui-button`).                              |
| `ui-field__help-tooltip`         | slot      |                                                                                       | The help the menu's Help shows (also `ui-tooltip`).              |
| `ui-field__decoration`           | slot      |                                                                                       | The host's badges and marks.                                     |
| `ui-field__description`          | slot      | `field-description`                                                                   | The description or inline help.                                  |
| `ui-field__message`              | slot      | `field-error`                                                                         | The validation message; empty while valid.                       |
| `ui-field__message-tooltip`      | slot      |                                                                                       | The tooltip showing the message with `messageDisplay="tooltip"`. |
| `data-label-layout`              | attribute | `label-control`, `control-label`, `label-colon-control`, `control-only`, `responsive` | Where the label sits.                                            |
| `data-size`                      | attribute | `xs`, `sm`, `md`, `lg`                                                                | The control size.                                                |
| `data-density`                   | attribute | `default`, `compact`                                                                  | The room the field keeps for its message and restore button.     |
| `data-restore-button`            | attribute | `true`                                                                                | The field draws its restore button (`showRestoreButton`).        |
| `data-change-layout`             | attribute | `inline`, `stacked`, `hidden`                                                         | Where the control shows the value a dirty field's edit replaced. |
| `data-message-display`           | attribute | `inline`, `tooltip`                                                                   | Where the validation message shows.                              |
| `data-validation`                | state     | `valid`, `invalid`, `warning`, `pending`                                              | Validation status.                                               |
| `data-dirty`                     | state     | `true`                                                                                | The value differs from the committed value.                      |
| `data-required`                  | state     | `true`                                                                                | A value is required.                                             |
| `data-readonly`                  | state     | `true`                                                                                | Read-only.                                                       |
| `data-disabled`                  | state     | `true`                                                                                | Disabled.                                                        |
| `data-touched`                   | state     | `true`                                                                                | Focus has left the field at least once.                          |
| `data-filled`                    | state     | `true`                                                                                | The value is not empty.                                          |
| `data-focused`                   | state     | `true`                                                                                | Focus is inside the field, popovers it opens included.           |
| `data-severity`                  | state     | `error`, `warning`                                                                    | On the message: the severity of the message shown.               |
| `ui-field-restore-button`        | root      |                                                                                       | A restore button (also `ui-button`).                             |
| `ui-field-previous-value`        | root      |                                                                                       | A previous-value marker.                                         |
| `ui-field-previous-value__value` | slot      |                                                                                       | The previous value, in a `<del>` element.                        |
| `ui-fieldset`                    | root      | `field-set`                                                                           | A fieldset's `<fieldset>`.                                       |
| `ui-fieldset__legend`            | slot      | `field-legend`                                                                        | The fieldset's `<legend>`.                                       |
