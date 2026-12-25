# Color Field

`ColorField` is a [field](FIELD.md) for a color value, stored as lowercase `#rrggbb` text (`#rrggbbaa` with alpha, or text in a chosen `valueFormat`) or `null`. It takes the field's props (`FieldInputProps<string | null>`), so it has a label and layout, validation, dirty state and restore, undo and redo, and an optional field menu. Its control is a trigger showing a [Color Swatch](COLOR-SWATCH.md) and the color text (or a swatch button and a text input to type a color into), which opens a picker built on React Aria's `ColorPicker`: a format choice, a saturation and brightness `ColorArea`, a hue `ColorSlider` (and, with `allowsTransparency`, an alpha one), a hex `ColorField` or one per color channel, an eye dropper, preset swatches (a `ColorSwatchPicker`) and a Clear button.

## UIC-COLOR-FIELD-1 - Contract

### UIC-COLOR-FIELD-1.1 - Field control

`ColorField` shall render a `Field` around its trigger, built with `useFieldControl`, and take the field's props. Its root element is the field's root, which carries `ui-color-field` beside `ui-field`. A field given no value, committed value or default starts with no color (`null`), and Clear returns to it.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/field/field-control.ts`
Verification: `src/components/color-field/color-field.test.tsx`

### UIC-COLOR-FIELD-1.2 - Trigger

A color's text runs left to right on any page: the value and the hex and typed inputs carry `dir="ltr"`. The control shall be a React Aria button (`ui-color-field__trigger`) holding a small `ColorSwatch` of the value (`ui-color-field__swatch`, which the reference sheet sizes from the field's height so it keeps the same inset from the frame at every `size`, picked or typed) and the color text (`ui-color-field__value`), written in `format`: `hex` (the default, in upper case: `#AABBCC`), `rgb`, `hsl` or `hsb`, or their alpha forms `hexa`, `rgba`, `hsla` and `hsba` (UIC-COLOR-FIELD-3.1), as CSS color text (`rgb(51, 102, 153)`, `hsl(210, 50%, 40%)`, `hsb(210, 66.67%, 60%)`). With no color the swatch is empty and the text is `placeholder` (the provider string `noColor` by default), with `data-placeholder` on the text. The trigger is named by the field label followed by the color text and described by the field's parts. A disabled field's trigger is disabled; a read-only field's trigger stays focusable, so its color can be reached and read, but opens no picker and ignores the clearing keys.

Implementation: `src/components/color-field/color-field.tsx`, `labs/reference/color-field.css`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-1.3 - Picker

Pressing the trigger, or Enter or Space on it, shall open a popover (`ui-color-field__popover`, below the trigger's start edge when space allows, flipping above when needed, on the `dropdown` overlay layer with `data-layer="dropdown"` and the z-index of `useLayerZIndex('dropdown')`, [UIC-PORTAL-2.2](PORTAL.md#uic-portal-22---stacking)) holding a dialog (`ui-color-field__dialog`) named by the field label, with focus moved into it: a saturation and brightness area (`ui-color-field__area`) and a hue slider (`ui-color-field__slider` with its `ui-color-field__track`), each with a thumb (`ui-color-field__thumb`) moved by pointer or arrow keys; the format's inputs (UIC-COLOR-FIELD-3.2), for the default `hex` format a hex input (`ui-color-field__hex` around `ui-color-field__input`) named by the provider string `hexColor`; and, unless the field is required, a Clear button (`ui-color-field__clear`, a `Button` named by the provider string `clear`), disabled while there is no color. In the reference sheet, Clear and the screen picker share a compact footer after the presets, in that keyboard order, with no empty rows between the content and footer. Escape or a press outside closes the picker and returns focus to the trigger. Locking the field (read-only or disabled) closes an open picker, and unlocking it does not reopen it. The area, track and thumbs carry React Aria's inline color gradients and positions, values the picker draws rather than styles.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-panel.tsx`, `labs/reference/color-field.css`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-1.4 - Hooks and caller attributes

`ColorField` shall carry the hooks below on top of the field's, append the caller's `className` to its root and forward caller `data-*` attributes to it. A caller `id` goes on the root, and the trigger's id derives from it (`<id>-control`).

Implementation: `src/components/color-field/color-field.tsx`
Verification: `src/components/color-field/color-field.test.tsx`

### UIC-COLOR-FIELD-1.5 - Hue wheel

`hueControl` shall choose how the picker edits the hue: `slider` (the default) draws the hue slider of UIC-COLOR-FIELD-1.3, and `wheel` draws in its place a React Aria color wheel (`ui-color-field__wheel`) with its ring (`ui-color-field__wheel-track`) and thumb (`ui-color-field__thumb`), whose input is the slider named `Hue`. The dialog publishes the choice as `data-hue-control`. Dragging the thumb around the ring, or the arrow keys, Page Up and Page Down on it, change the hue alone, wrapping from 359 to 0 and back, and keep the saturation, brightness and alpha. The wheel is 160 pixels across with a 20-pixel ring, geometry its thumb follows; its inline gradient, size and thumb position are values the picker draws, and the stylesheet owns its look. The area, alpha slider, inputs, swatches, eye dropper and Clear stay as they are. Switching `hueControl` while the picker is open keeps the color, the draft and the open picker, and moves focus from the hue control it replaces to the new one.

Implementation: `src/components/color-field/color-field-panel.tsx`, `src/components/color-field/color-field.tsx`, `src/primitives/colors.ts`, `labs/reference/color-field.css`
Verification: `src/components/color-field/color-field-panel.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-1.6 - Open state

`isOpen`, `defaultOpen` and `onOpenChange` (`OpenStateProps`) shall let an owner open and close the picker and learn of each request; closing commits the picked color as a press outside does (UIC-COLOR-FIELD-2.1). A read-only or disabled field draws the picker closed whatever `isOpen` says and never asks to open it; a picker open when the field locks closes through `onOpenChange(false)` and stays closed when the field unlocks.

Implementation: `src/components/color-field/color-field.tsx`, `src/utils/use-locked-open-state.ts`
Verification: `src/components/color-field/color-field.test.tsx`

## UIC-COLOR-FIELD-2 - Value

### UIC-COLOR-FIELD-2.1 - Picking and committing

Each change in the picker (the area, a slider, a committed input, a swatch or the eye dropper) shall set the value in its stored format (lowercase `#rrggbb` by default, UIC-COLOR-FIELD-3.4) through `onChange`, and the value commits when the picker closes, so `onCommit` hears the color picked, not each step of a drag.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-panel.tsx`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-2.2 - Clearing

The picker's Clear button, which then closes the picker and returns focus to the trigger, and Backspace or Delete on the focused trigger shall clear an optional value to `null` and commit it. A required field has no Clear button and ignores those keys; every other key on the trigger goes on to the field, for its undo and redo chords.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-panel.tsx`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-2.3 - Field behaviour

`ColorField` shall show each validation status, show dirty state, with a restore button given `showRestoreButton`, undo and redo with the field's chords from its trigger, and, inside `FieldMenus`, offer the field menu, whose Clear removes the color and Set to default puts the default back.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/field/field.tsx`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-2.4 - Form value

With `name`, the field shall render a hidden input of that name holding the value in its stored format (empty while there is no color), so a form submits the color as a native color input does; a disabled field submits nothing. A non-empty value that is no color, such as one loaded from elsewhere, shows no color and is invalid with the provider's `colorUnreadable` string, so a form does not submit it; a readable value clears the issue.

Implementation: `src/components/color-field/color-field.tsx`
Verification: `src/components/color-field/color-field.test.tsx`, `e2e/color-field.spec.ts`

## UIC-COLOR-FIELD-3 - Formats and channels

### UIC-COLOR-FIELD-3.1 - Alpha

The picker shall offer opacity, an alpha slider (`ui-color-field__slider` with `data-channel="alpha"`, after the hue slider, which carries `data-channel="hue"`) and an Alpha input, whenever the color it shows has alpha: always with `allowsTransparency`, and otherwise while the color is translucent (`#33669980`, `rgba()`, `hsla()`, `hsba()`), whether stored, set from outside, typed into the closed field or reached in the picker. Once offered, opacity stays until the picker closes on an opaque color, so the alpha can go anywhere from 0 to 1, opaque included, without the slider or input going away or losing focus. `allowsTransparency` is the explicit way to offer opacity for an opaque color, and includes the alpha in the display and storage formats (`#AABBCCFF` with its exact alpha byte, `rgba(51, 102, 153, 0.5)` with decimal alpha displayed to two decimals by default, stored as lowercase `#rrggbbaa` unless `valueFormat` says otherwise). Without it a translucent color is written and stored with its alpha (`#33669980`, `rgba(51, 102, 153, 0.5)`) and an opaque one without (`#336699`). The default alpha slider's track carries React Aria's inline gradient, and the reference sheet draws a checkerboard under it on the slider, so transparency shows against it. While the picker offers no opacity it edits the color alone: its area, sliders, inputs, preset swatches and eye dropper never change the alpha. The hex input never changes the alpha either, as its six digits hold none, whether or not opacity is offered: an alpha in text typed or pasted into it (`#12345678`, `rgba(1, 2, 3, 0.5)`) is dropped without an error. A translucent value keeps its exact alpha through every pick, format switch, commit, submission and reopening, so no alpha is silently dropped. Typing a translucent color into the closed field (UIC-COLOR-FIELD-4.3) stores it with its alpha. The formats are `hex`, `rgb`, `hsl` and `hsb`; alpha follows from the color and `allowsTransparency`, not from the format.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-panel.tsx`, `src/components/color-field/color-values.ts`
Verification: `src/components/color-field/color-field-channels.test.tsx`, `src/components/color-field/color-values.test.ts`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-3.2 - Channel inputs

The picker's inputs (`ui-color-field__channels`) shall follow the format: a hex input for `hex`, and otherwise one number input per channel of the format's color space (`ui-color-field__channel` around `ui-color-field__input`): Red, Green and Blue for `rgb`, Hue, Saturation and Lightness for `hsl`, Hue, Saturation and Brightness for `hsb`. While the picker offers opacity (UIC-COLOR-FIELD-3.1) an Alpha input ends them. Each channel input has a visible label (`ui-color-field__channel-label`, a React Aria `Label`), the first letter of its name in the locale (R, G and B; H, S and L or B; A), above the input. The hex input has the visible label `#` only beside the Alpha input, so the two stay aligned; without opacity it has no label row and is named by `aria-label`. The label also holds the whole name (`Hex color` from the provider string `hexColor`, or the channel's name from React Aria, such as `Red`) as hidden text, so the input is named by the whole name, which starts with the visible letter; the hex input is named `Hex color` either way, and its text keeps its `#`. The arrow keys step a channel, and a typed number sets it on Enter or when focus leaves. A channel's text is read as a number field reads it (UIC-NUMBER-FIELD-1.2): a fraction is read with the locale's decimal sign, or with a dot where the dot has no other meaning, and rounded to the channel's step (`62.5` in Saturation is 63%); digits grouped as no locale writes them stay in the input, marked invalid, keep the color as it was and report the provider string `numberUnreadable` as the field's message until they are corrected or the picker closes. The hex input reads its whole text on Enter or when focus leaves, in any form the closed field reads (UIC-COLOR-FIELD-4.3): hex with or without `#`, a color function or a CSS color name, so `rgb(1, 2, 3)` sets #010203. It never filters characters out of the text into a different color: text that is no color stays in the input, marked invalid, keeps the color as it was and reports the provider string `colorUnreadable` as the field's message until it is corrected or the picker closes; empty text puts the color's text back. The vertical wheel over a channel's field, focused or not, steps that channel alone by its step (1 for red, green, blue, hue, saturation, lightness and brightness, 0.01 for alpha) within its range: one step for each wheel notch, up to raise and down to lower, a trackpad's smaller deltas adding up to a step. The picker's color, the other inputs, the area, the sliders and the trigger's swatch follow, alpha is kept, and the page does not scroll while the wheel is over the field. A zoom gesture (the wheel with Ctrl or Meta) and a mostly horizontal wheel stay the browser's, and the hex input takes no wheel. The picker opens only while the field is editable, so a read-only or disabled field offers neither the inputs nor the wheel.

Implementation: `src/components/color-field/color-field-channels.tsx`, `src/components/color-field/color-field-number-input.tsx`, `src/components/color-field/color-values.ts`, `src/components/color-field/css-color-names.ts`, `src/utils/use-wheel-steps.ts`
Verification: `src/components/color-field/color-field-channels.test.tsx`, `src/components/color-field/color-values.test.ts`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-3.3 - Format choice

With two or more `formats`, the picker shall start with a format choice (`ui-color-field__format`, a `SegmentedChoice` named by the provider string `colorFormat`) holding a segment per format, labelled with its name in upper case (`HEX`, `RGB`). Switching the format keeps the color and its alpha. Picking a segment calls `onFormatChange` and, while the format is uncontrolled (starting at `defaultFormat`, `hex` by default), switches the trigger text and the picker's inputs to that format; a controlled `format` changes only when the caller passes a new one.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-channels.tsx`, `src/core/strings.ts`
Verification: `src/components/color-field/color-field-channels.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-3.4 - Stored format

`valueFormat` shall choose the text the value is stored as: `hex` in lower case (`#336699`, `#33669980`) and the other formats as CSS color text (`rgb(51, 102, 153)`, `hsla(210, 50%, 40%, 0.5)`), with the exact normalized alpha in functional color values and the alpha byte in hex. Without it the value is stored as `hex`. A stored value that is not `hex` is still read in any of the formats, with or without alpha, and hex digits may omit the `#`.

Implementation: `src/components/color-field/color-field.tsx`, `src/components/color-field/color-values.ts`
Verification: `src/components/color-field/color-field-channels.test.tsx`, `src/components/color-field/color-values.test.ts`

### UIC-COLOR-FIELD-3.5 - Opacity scale

The host may set `alphaScale` to `byte` (integers from 0 to 255) or `normalized` (0.00 to 1.00 with two fraction digits in the locale). The closed trigger and the typeable field show a separately labelled opacity value for a readable color, including a read-only color. The byte readout includes its denominator, as in `Alpha: 128/255`. Typed and copyable color text keeps valid color notation and its exact alpha. A separate readout can round for display while the original color remains intact.

When opacity is offered, its numeric input and slider use that scale, stepping by 1 or 0.01 respectively. The slider exposes the same numeric range and localized value to assistive technology. The picker takes edits in the selected units and converts them to the color's normalized alpha. Opening the picker, focusing and leaving an unchanged channel, or changing the scale preserves the exact stored and submitted color. The existing percentage picker and closed color text remain the defaults when `alphaScale` is omitted.

Implementation: `src/components/color-field/color-field-alpha.tsx`, `src/components/color-field/color-field-number-input.tsx`, `src/components/color-field/color-field.tsx`, `src/components/color-field/color-field-entry.tsx`
Verification: `src/components/color-field/color-field-alpha.test.tsx`, `e2e/color-field.spec.ts`

## UIC-COLOR-FIELD-4 - Presets, eye dropper and typing

### UIC-COLOR-FIELD-4.1 - Preset swatches

With `swatches`, the picker shall offer those colors as a [swatch picker](COLOR-SWATCH.md) (`ui-color-field__swatches`, also `ui-color-swatch-picker`) of small swatches, named by React Aria (`Color swatches`), whose swatch of the current color is selected. Picking a swatch sets the value like any change in the picker and leaves the picker open. A color listed twice is two separate swatches, each pickable.

Implementation: `src/components/color-field/color-field-panel.tsx`, `src/components/color-swatch/color-swatch-picker.tsx`
Verification: `src/components/color-field/color-field-panel.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-4.2 - Eye dropper

With `allowsEyeDropper`, where the browser has the EyeDropper API, the picker shall draw an eye dropper button (`ui-color-field__eye-dropper`, a `Button` with the `eye-dropper` glyph named by the provider string `pickScreenColor`). Pressing it opens the browser's eye dropper; a sampled color sets the value like any change in the picker, and a dismissed one changes nothing. A sample belongs to the open picker: pressing the button again, closing the picker (which a read-only or disabled field also does) or unmounting the field aborts it through the API's `signal`, and a color it returns anyway changes nothing, also after the picker reopens. Where the browser has no eye dropper, no button is drawn, and the color is picked as usual. The eye dropper is optional (`allowsEyeDropper` is `false` by default) and only a press starts a sample. The lab shows a field with and without it, says whether this browser can sample the screen and why not (no EyeDropper API, or a page that is not a secure context), and reports the sampled value and the commit, so a cancelled sample visibly leaves the color as it was.

Implementation: `src/components/color-field/color-field-eye-dropper.tsx`, `src/core/glyphs.tsx`, `src/core/strings.ts`
Verification: `src/components/color-field/color-field-eye-dropper.test.tsx`, `src/components/color-field/color-field-eye-dropper-lifetime.test.tsx`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-4.3 - Typing a color

With `allowsTyping`, the control shall be a group (`ui-color-field__group`) of a trigger button holding only the swatch, named by the provider string `colorPicker` from the label (`Accent picker`), and a React Aria text field (`ui-color-field__entry` around `ui-color-field__input`) that carries the control's id, description and states (the form value is the hidden input of UIC-COLOR-FIELD-2.4, so a form holds the color once) and shows the color text in the format, or nothing with `placeholder` as its hint. The input takes the field's `autoComplete`, `inputMode`, `spellCheck` and `enterKeyHint` (UIC-FIELD-8.3). Typed text applies as it is typed: a color in any CSS form (hex with or without `#`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `hsb()`, `hsba()` in any case, with commas or with spaces and an alpha after a slash, such as `rgb(1 2 3 / 50%)` and `hsl(120deg 50% 50%)`, or a CSS color name such as `rebeccapurple`; a fraction without its leading zero, as `.5`, percent RGB channels, as `rgb(100% 0% 0%)`, and HSL or HSB channels without `%`, as `hsl(120 50 50)`, read too) sets the value in its stored format at once (HSL and HSB channels rounded to two decimals, so a stored text stored again stays the same), so the form value, `onChange` and a submit started while the input has focus all hold the color on screen, and empty text clears an optional value. Other text leaves the value as it is. Enter, or focus leaving the input, ends the typing: the input then shows the value in its format, and text that is no color (or empty text in a required field) puts back the value the typing started from. Enter also commits; otherwise the field commits once focus leaves it (UIC-FIELD-1.11), so moving to the swatch button or Tab to the restore button commits nothing. A value replaced from outside while text is typed (a controlled owner's new value, or one that refuses the typed color) retires the typed text, and the input shows the new value. Escape puts back the value the typing started from and its text; Enter and Escape that an input method composition owns (pressed during it, or the Enter that confirms a candidate, reported with key code 229) are left to the input method and neither apply nor put back the text. A native form reset that a listener cancels (UIC-FIELD-2.6) keeps the typed text and the value it set; one that goes through drops the text and shows the initial value. The field's undo and redo chords work from the input. A read-only or disabled field's input is read-only or disabled and its button disabled.

Implementation: `src/components/color-field/color-field-entry.tsx`, `src/components/color-field/color-field.tsx`, `src/components/color-field/color-values.ts`, `src/components/color-field/css-color-names.ts`, `src/core/strings.ts`
Verification: `src/components/color-field/color-field-entry.test.tsx`, `src/components/color-field/color-values.test.ts`, `e2e/color-field.spec.ts`

### UIC-COLOR-FIELD-4.4 - Unreadable drafts

While the typed text of UIC-COLOR-FIELD-4.3 is no color, the field shall report a draft issue (UIC-FIELD-3.11) with the provider's `colorUnreadable` string, and while it is empty in a required field, the `valueRequired` string; the issue ends when the text is corrected, applied or put back. An unreadable color, typed or given, carries the validity `badInput` (UIC-FIELD-3.6).

Implementation: `src/components/color-field/color-field-entry.tsx`
Verification: `src/components/form/form-validity.test.tsx`, `e2e/form.spec.ts`

## Hooks

| Hook                            | Kind      | Values                                                                                 | Description                                                                       |
| ------------------------------- | --------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `ui-color-field`                | root      |                                                                                        | The field's root (also `ui-field`).                                               |
| `ui-color-field__trigger`       | slot      |                                                                                        | The button that opens the picker; with `allowsTyping`, holding only the swatch.   |
| `ui-color-field__group`         | slot      |                                                                                        | With `allowsTyping`: the swatch button and the text field.                        |
| `ui-color-field__entry`         | slot      |                                                                                        | With `allowsTyping`: the text field around the typed input.                       |
| `ui-color-field__swatch`        | slot      |                                                                                        | The swatch in the trigger (also `ui-color-swatch`).                               |
| `ui-color-field__alpha-value`   | slot      |                                                                                        | The closed field's localized opacity readout when a scale is specified.           |
| `ui-color-field__alpha-fill`    | slot      |                                                                                        | The scaled slider’s color, fading from transparent to opaque on its track.        |
| `ui-color-field__value`         | slot      |                                                                                        | The color text, or the placeholder.                                               |
| `ui-color-field__popover`       | slot      |                                                                                        | The picker popover.                                                               |
| `ui-color-field__dialog`        | slot      |                                                                                        | The dialog inside the popover.                                                    |
| `ui-color-field__area`          | slot      |                                                                                        | The saturation and brightness area.                                               |
| `ui-color-field__format`        | slot      |                                                                                        | The format choice (also `ui-segmented-choice`).                                   |
| `ui-color-field__slider`        | slot      |                                                                                        | The hue or alpha slider.                                                          |
| `ui-color-field__wheel`         | slot      |                                                                                        | With `hueControl="wheel"`: the hue wheel.                                         |
| `ui-color-field__wheel-track`   | slot      |                                                                                        | The hue wheel's ring.                                                             |
| `ui-color-field__track`         | slot      |                                                                                        | A slider's track.                                                                 |
| `ui-color-field__thumb`         | slot      |                                                                                        | A thumb of the area or the slider.                                                |
| `ui-color-field__channels`      | slot      |                                                                                        | Holds the format's inputs.                                                        |
| `ui-color-field__hex`           | slot      |                                                                                        | The hex color field around its input.                                             |
| `ui-color-field__channel`       | slot      |                                                                                        | A channel's number field around its input.                                        |
| `ui-color-field__channel-label` | slot      |                                                                                        | The visible label above a channel input, its initial, or `#` above the hex input. |
| `ui-color-field__input`         | slot      |                                                                                        | The hex, channel or typed input.                                                  |
| `ui-color-field__eye-dropper`   | slot      |                                                                                        | The eye dropper button (also `ui-button`).                                        |
| `ui-color-field__swatches`      | slot      |                                                                                        | The preset swatches (also `ui-color-swatch-picker`).                              |
| `ui-color-field__clear`         | slot      |                                                                                        | The Clear button (also `ui-button`).                                              |
| `data-hue-control`              | attribute | `slider`, `wheel`                                                                      | On the dialog: how the picker edits the hue.                                      |
| `data-placeholder`              | state     | `true`                                                                                 | On the text: no color is set, so it shows the placeholder.                        |
| `data-layer`                    | attribute | `dropdown`                                                                             | On the popover: its overlay layer; the z-index is set inline from it.             |
| `data-placement`                | state     | `top`, `bottom`, `left`, `right`, `center`                                             | On the popover: the side it opened on (React Aria).                               |
| `data-trigger`                  | state     | `DialogTrigger`                                                                        | On the popover: what opened it (React Aria).                                      |
| `data-entering`                 | state     | `true`                                                                                 | On the popover: opening (React Aria).                                             |
| `data-exiting`                  | state     | `true`                                                                                 | On the popover: closing (React Aria).                                             |
| `data-orientation`              | state     | `horizontal`, `vertical`                                                               | On the slider and its track (React Aria).                                         |
| `data-dragging`                 | state     | `true`                                                                                 | On a thumb and the track: being dragged (React Aria).                             |
| `data-hovered`                  | state     | `true`                                                                                 | On the trigger, a thumb, the track and the input (React Aria).                    |
| `data-pressed`                  | state     | `true`                                                                                 | On the trigger: being pressed (React Aria).                                       |
| `data-focused`                  | state     | `true`                                                                                 | On the trigger, a thumb, the track and the input (React Aria).                    |
| `data-focus-visible`            | state     | `true`                                                                                 | On the trigger, a thumb, the track and the input (React Aria).                    |
| `data-disabled`                 | state     | `true`                                                                                 | On the trigger and the picker parts: disabled (React Aria).                       |
| `data-channel`                  | state     | `hex`, `red`, `green`, `blue`, `hue`, `saturation`, `lightness`, `brightness`, `alpha` | On the hex and channel fields (React Aria) and the sliders: the channel it edits. |
| `data-invalid`                  | state     | `true`                                                                                 | On the hex field and its input: invalid text (React Aria).                        |
| `data-readonly`                 | state     | `true`                                                                                 | On the hex field: read-only (React Aria).                                         |
| `data-required`                 | state     | `true`                                                                                 | On the hex field: required (React Aria).                                          |
