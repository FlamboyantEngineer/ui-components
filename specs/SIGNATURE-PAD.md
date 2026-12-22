# Signature Pad

`SignaturePad` is a [field](FIELD.md) for a signature. The reader draws it with a mouse, a pen or a touch on an SVG canvas, as smoothed strokes with Undo stroke and Clear, types their name instead, the keyboard alternative to drawing, or gives an existing image of their signature, uploaded or pasted. The value is plain data: a drawn signature (`DrawnSignature`: SVG path data per stroke in a drawing space), a typed one (`TypedSignature`: the name) or an image one (`ImageSignature`: the image as a `data:` URL with its type and size), and `null` while empty. It takes the field's props (`FieldInputProps<SignatureValue | null>`), so it has a label and layout, a description, validation, dirty state and restore, undo and redo, and an optional field menu. `formatSignatureSvg` and `formatSignatureDataUrl` turn a drawing into standalone SVG markup or a `data:` URL, to store, to show through [Svg Markup](SVG-MARKUP.md) or as an image.

Pointer ownership and drag lifecycle cleanup follow the shared [drag interaction contract](DRAG-INTERACTIONS.md).

## UIC-SIGNATURE-PAD-1 - Contract

### UIC-SIGNATURE-PAD-1.1 - Field control

`SignaturePad` shall render a `Field` around its controls, built with `useFieldControl`. Its root element is the field's root, which carries `ui-signature-pad` beside `ui-field` and publishes the mode shown in `data-mode` (`draw`, `type` or `image`). A field given no value, committed value or default starts empty (`null`), and Clear empties it.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `labs/reference/signature-pad.css`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-1.2 - Drawing area

In the draw mode, the field's control shall be the drawing area (`ui-signature-pad__surface`, role `img`), named by the field label (`aria-labelledby`, or `aria-label` in the `control-only` layout) and described first by its stroke count (the provider string `signatureStrokes`: "Drawing area, empty", "Drawing area, 2 strokes"), then by the field's description, decoration and message, with `aria-invalid` while invalid. It is focusable from script but not in the tab order (`tabIndex="-1"`), so a restore or a blocked form submit moves focus to it without adding a tab stop that the keyboard cannot use. It holds the canvas (`ui-signature-pad__canvas`), an `<svg>` whose `viewBox` is the drawing space and which fills the area, and one path per stroke (`ui-signature-pad__stroke`), unfilled in `currentColor` with round caps and joins and a stroke width that does not scale with the area.

Implementation: `src/components/signature-pad/signature-surface.tsx`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-1.3 - Form value

With `name`, a form shall submit the value as JSON text under that name through one hidden input (empty text while empty); a disabled field submits nothing. The JSON is written only with `name`, and once for each value, not on every render. The name also shows the nearest form's external errors for it (UIC-FIELD-3.9).

Implementation: `src/components/signature-pad/signature-pad.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`

### UIC-SIGNATURE-PAD-1.4 - Read-only and disabled

A read-only or disabled field shall show its signature and refuse every change: the drawing area ignores the pointer, Undo stroke and Clear are disabled, the image actions are disabled and a paste ignored, the name input is natively read-only or disabled and the mode choice is read-only or disabled. Becoming read-only or disabled during a stroke shall release capture, clear the live path and drawing state, and abandon the stroke without changing or committing the signature. Unlocking requires a new press.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/components/signature-pad/signature-surface.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`

### UIC-SIGNATURE-PAD-1.5 - Hooks and caller attributes

`SignaturePad` shall carry the hooks below on top of the field's, append the caller's `className` to its root and forward caller `data-*` attributes to it. A caller `id` goes on the root, and the control's id derives from it (`<id>-control`).

Implementation: `src/components/signature-pad/signature-pad.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`

### UIC-SIGNATURE-PAD-1.6 - Icon controls

The pad's controls shall be icon-only, each named by its provider string and showing that name in a tooltip on hover and on keyboard focus: the mode choice's segments (`iconOnly`, [UIC-SEGMENTED-CHOICE-1.7](SEGMENTED-CHOICE.md#uic-segmented-choice-17---icon-only-segments)) draw the edit glyph for Draw, the italic glyph for Type and the image glyph for Image, and keep the radio semantics of the choice; the actions are small [Buttons](BUTTON.md) with the undo glyph for Undo stroke, the upload glyph for Upload image, the clipboard glyph for Paste image and the delete glyph for Clear. Disabled states, focus rings and target sizes are the Segmented Choice's and the Button's own.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/components/signature-pad/signature-surface.tsx`, `src/components/signature-pad/signature-image.tsx`, `src/core/glyphs.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

## UIC-SIGNATURE-PAD-2 - Drawing

### UIC-SIGNATURE-PAD-2.1 - Strokes

Pressing the primary button of a mouse, a pen or a touch on the canvas shall start a stroke, capture the pointer and publish `data-drawing` on the drawing area; each move adds its position, mapped from the canvas box to the drawing space and kept inside it, and the stroke shows as it is drawn. Releasing the pointer ends the stroke: its path joins the drawing, which becomes the value and is committed. A cancelled pointer drops the stroke, and so does anything that changes what it was drawn against while it is under way: a value replaced from outside (in the same drawing space or another), a restore, a clear, an accepted form reset (even of an empty pad), or the pad turning read-only or disabled; the dropped stroke reports no change or commit, and a reset a listener cancels keeps it. An equal value given again keeps the stroke. Replacing two paths with one multiline path changes the drawing, even when its visible lines coincide. Other buttons and a second pointer during a stroke are ignored, and the canvas takes no touch gesture (`touch-action: none`), so drawing never scrolls the page. A new drawing's space is 600 by 200; a drawing keeps its own space, so strokes added to a stored signature line up with it.

Implementation: `src/components/signature-pad/signature-surface.tsx`, `src/components/signature-pad/signature-pad.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-2.2 - Smoothing

A stroke's path data shall start at its first position, run as quadratic curves through the midpoints between the following positions and end with a line to the last one, which smooths the jitter of a hand-drawn line. Positions closer than 1.5 units to the previous kept one are dropped (the last position is always kept, so a short stroke whose points all stay near the first still ends at its last position), only the trailing curve and endpoint need recomputing as the pointer moves, coordinates are rounded to one decimal, and a stroke of one position, or one that ends exactly where it started with every point near it, is a zero-length line, which the round cap draws as a dot.

Implementation: `src/components/signature-pad/signature-path.ts`
Verification: `src/components/signature-pad/signature-path.test.ts`

### UIC-SIGNATURE-PAD-2.3 - Undo stroke and Clear

The draw mode shall end with Undo stroke and Clear icon buttons (in `ui-signature-pad__actions`, named by the provider strings `undoStroke` and `clear`, UIC-SIGNATURE-PAD-1.6). Undo stroke removes the last stroke and Clear removes them all, each committing the result; a drawing left with no stroke is `null`. Both are disabled while the drawing is empty; in an editable pad they stay focusable then (`aria-disabled`), so the press that empties the drawing keeps focus on the button. The image mode's Clear does the same.

Implementation: `src/components/signature-pad/signature-surface.tsx`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-2.4 - Standalone output

`formatSignatureSvg(drawing)` shall return SVG markup of the drawing: its space as the `viewBox`, `width` and `height`, and one path per stroke, unfilled, in `currentColor`, three units wide with round caps and joins, so inlined markup takes the text color and an image draws in black. Path data is escaped, so no value can break out of its attribute. `formatSignatureDataUrl(drawing)` returns the markup as a `data:image/svg+xml` URL.

Implementation: `src/components/signature-pad/signature-path.ts`
Verification: `src/components/signature-pad/signature-path.test.ts`, `e2e/signature-pad.spec.ts`

## UIC-SIGNATURE-PAD-3 - Typing

### UIC-SIGNATURE-PAD-3.1 - Choosing how to sign

`modes` lists the ways the signer may sign, in the order offered: `draw`, `type` and `image` (all three by default; an empty list counts as `draw`). With more than one, the field shall start with a [Segmented Choice](SEGMENTED-CHOICE.md) (`ui-signature-pad__modes`) named by the provider string `signatureMethod`, between them (`signatureDraw`, `signatureType`, `signatureImage`). The mode shown follows the value: a drawn value shows the draw mode, a typed value the type mode and an image value the image mode; an empty field shows the mode of the value it last held or the mode last chosen while it is offered, else the first mode. Choosing another mode while the field holds a value of the current one empties and commits it, so the field never keeps a hidden signature given another way. With one mode there is no choice and an empty field shows that mode, also when a mode is withdrawn while an empty field shows it; a value of a mode no longer offered keeps showing in its mode until it is cleared, so withdrawing a mode never erases a saved signature.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-3.2 - Typed name

In the type mode, the field's control shall be a text input (`ui-signature-pad__input`) named by the field label, described by its description and message, with `aria-required` and `aria-invalid` as the field sets them, the `name` autofill hint and the provider string `signatureTypePlaceholder` as its hint. Typing sets a typed signature with the text as typed; blank text sets `null`. Enter, or focus leaving the field (UIC-FIELD-1.11), commits the value, so Tab from the edited input reaches the restore button without committing. An Enter an input method composition owns (pressed during it, or the Enter that confirms a candidate, reported with key code 229) is left to the input method and commits nothing.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-3.3 - Field behaviour

`SignaturePad` shall show each validation status (a required field is invalid while empty: no value, typed text that is blank or a drawing with no stroke, whether typed, drawn or given as `value`, `defaultValue` or `committedValue`; such a value stays as given, it is never replaced by `null` unasked), show dirty state, with a restore button given `showRestoreButton`, undo and redo with the field's chords from its controls, and, inside `FieldMenus`, offer the field menu, whose Clear empties the signature.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/components/field/field.tsx`
Verification: `src/components/signature-pad/signature-pad.test.tsx`, `e2e/signature-pad.spec.ts`

## UIC-SIGNATURE-PAD-4 - Image

### UIC-SIGNATURE-PAD-4.1 - Image area

In the image mode, the field's control shall be the image area (`ui-signature-pad__image-surface`, role `img`, publishing `data-empty` while it holds no image), named and described like the drawing area (UIC-SIGNATURE-PAD-1.2) and focusable from script only. It shows the image as a decorative `<img>` (`ui-signature-pad__image-preview`, empty `alt`, not draggable), which the reference stylesheet fits inside the area, keeping its aspect ratio, over the area's own background, so a transparent image stays transparent; while empty it shows, and is described first by, the provider string `signatureImageEmpty` (`ui-signature-pad__image-hint`). The area, its actions and its message sit in `ui-signature-pad__image`.

Implementation: `src/components/signature-pad/signature-image.tsx`, `labs/reference/signature-pad.css`
Verification: `src/components/signature-pad/signature-image.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-4.2 - Upload and paste

The image mode's actions (`ui-signature-pad__actions`, icon buttons as in UIC-SIGNATURE-PAD-1.6) shall be Upload image (`uploadSignatureImage`), which opens the file chooser for PNG, JPEG, WebP and GIF images, emptied first so the same file chosen again is read again; Paste image (`pasteSignatureImage`), which reads the first image the clipboard holds through the asynchronous Clipboard API; and Clear, disabled while the area is empty. A paste anywhere in `ui-signature-pad__image` (the area once clicked, or one of its buttons focused) takes the first image file it carries. A taken image becomes the value and is committed: an `ImageSignature` whose `src` is the file read as a `data:` URL, with the file's `type` and the image's natural `width` and `height` in pixels. The value holds no object URL or other temporary browser resource, so it needs no clean-up and serializes as it is; each upload or paste owns its work from the request, a Paste image from before its clipboard read, through decoding: one that settles after a later one began, after the image was deleted, after the image mode left, after the value was replaced by a different one (an equal one a render rebuilt drops nothing), after the field was made read-only or disabled, or after the pad unmounted is dropped, leaving the mode, the value and the status message as they are. The file chooser's hidden input stays mounted in every mode, so the field menu (UIC-SIGNATURE-PAD-5.1) opens it from the same user action.

Implementation: `src/components/signature-pad/signature-image.tsx`, `src/components/signature-pad/signature-image-file.ts`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-image.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-4.3 - Refused images

A file that is not a PNG, JPEG, WebP or GIF image, one larger than `maxImageSize` bytes (2 MB by default), and one the browser cannot read or decode shall leave the value as it is and show why in the image area's status message (`ui-signature-pad__image-message`, role `status`): the provider strings `signatureImageType`, `signatureImageSize` with the limit formatted as a byte size, and `signatureImageUnreadable`. A paste or a Paste image that finds no image, or that the browser refuses to read, shows `signatureImageNoPaste`. The message clears when an image is taken or the area is cleared.

Implementation: `src/components/signature-pad/signature-image.tsx`, `src/components/signature-pad/signature-image-file.ts`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-image.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-4.4 - Image values

An image value shall follow the field like the other kinds: it is empty when its `src` is empty, so a required field is invalid without one; it submits as JSON (UIC-SIGNATURE-PAD-1.3), its `data:` URL included; it restores, resets to the committed value and follows a controlled `value`. While the field is read-only or disabled, Upload image, Paste image and Clear are disabled and a paste is ignored. A host stores the value as it is, or shows `src` as an image source.

Implementation: `src/components/signature-pad/signature-pad.tsx`, `src/components/signature-pad/signature-image.tsx`
Verification: `src/components/signature-pad/signature-image.test.tsx`, `e2e/signature-pad.spec.ts`

## UIC-SIGNATURE-PAD-5 - Field menu

### UIC-SIGNATURE-PAD-5.1 - Pad actions

Inside `FieldMenus` (UIC-FIELD-6), the field menu shall list the pad's actions first, followed by a separator and the caller's `menu` (Clear and Reset by default), each only while it applies to the mode shown (the one chosen in `ui-signature-pad__modes`) and the value, changing as soon as either does: in the image mode, Upload image and Paste image, empty or not, and Delete image (`deleteSignatureImage`) while an image is held, in place of the field's Clear, which would do the same; in the draw mode, Undo stroke while the drawing has a stroke; in the type mode, none. No action switches the mode. They run the same paths as the pad's buttons: Upload image and Paste image open the file chooser within the menu's user action or read the clipboard, with the checks, limits, messages and dropped stale reads of UIC-SIGNATURE-PAD-4.2 and UIC-SIGNATURE-PAD-4.3, so a cancelled or refused file keeps the signature; Delete image and Undo stroke commit the result, a drawing left with no stroke being `null`. `onMenuAction` hears only the caller's entries. A custom id matching a pad action never runs that action. An empty `menu` omits the pad actions, leaving only Help if the field has help. The `menuIcons` prop on `FieldMenus` sets the icons of the pad's actions (`upload-image`, `paste-image`, `delete-image`, `undo-stroke`) and the field's by name ([UIC-MENU-6.1](MENU.md#uic-menu-61---action-icon-maps)), `null` removing one, without changing what they do.

Implementation: `src/components/signature-pad/signature-pad-menu.ts`, `src/components/signature-pad/signature-image.tsx`, `src/core/strings/field.ts`
Verification: `src/components/signature-pad/signature-pad-menu.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-5.2 - Opening the menu

The menu shall open anywhere in the field, from the drawing area, the image area and the typed name's input alike, with a secondary click, a long touch, Shift+F10 or the Context Menu key, and return focus to the field's control when it closes (UIC-FIELD-6). A native paste in the image mode still takes the pasted image (UIC-SIGNATURE-PAD-4.2).

Implementation: `src/components/field/field-menu.tsx`, `src/components/signature-pad/signature-pad.tsx`
Verification: `src/components/signature-pad/signature-pad-menu.test.tsx`, `e2e/signature-pad.spec.ts`

### UIC-SIGNATURE-PAD-5.3 - Locked fields

While the field is read-only, the pad's actions shall show disabled, like the field's Clear; while it is disabled, no menu opens.

Implementation: `src/components/signature-pad/signature-pad-menu.ts`
Verification: `src/components/signature-pad/signature-pad-menu.test.tsx`, `e2e/signature-pad.spec.ts`

## Hooks

| Hook                              | Kind  | Values                  | Description                                                                   |
| --------------------------------- | ----- | ----------------------- | ----------------------------------------------------------------------------- |
| `ui-signature-pad`                | root  |                         | The field's root (also `ui-field`).                                           |
| `ui-signature-pad__modes`         | slot  |                         | The choice between drawing, typing and an image (also `ui-segmented-choice`). |
| `ui-signature-pad__surface`       | slot  |                         | The drawing area (role `img`).                                                |
| `ui-signature-pad__canvas`        | slot  |                         | The `<svg>` canvas inside the drawing area.                                   |
| `ui-signature-pad__stroke`        | slot  |                         | One stroke's `<path>`.                                                        |
| `ui-signature-pad__actions`       | slot  |                         | Holds Undo stroke and Clear, or Upload image, Paste image and Clear.          |
| `ui-signature-pad__input`         | slot  |                         | The typed name's `<input>`.                                                   |
| `ui-signature-pad__image`         | slot  |                         | The image mode's area, actions and message.                                   |
| `ui-signature-pad__image-surface` | slot  |                         | The image area (role `img`).                                                  |
| `ui-signature-pad__image-preview` | slot  |                         | The image's `<img>`.                                                          |
| `ui-signature-pad__image-hint`    | slot  |                         | The empty image area's hint.                                                  |
| `ui-signature-pad__image-message` | slot  |                         | Why an image was refused (role `status`).                                     |
| `data-mode`                       | state | `draw`, `type`, `image` | On the root: the mode shown.                                                  |
| `data-empty`                      | state | `true`                  | On the image area: it holds no image.                                         |
| `data-drawing`                    | state | `true`                  | On the drawing area: a stroke is being drawn.                                 |
| `data-invalid`                    | state | `true`                  | On the input: invalid (React Aria).                                           |
| `data-disabled`                   | state | `true`                  | On the input: disabled (React Aria).                                          |
| `data-hovered`                    | state | `true`                  | On the input: under the pointer (React Aria).                                 |
| `data-focused`                    | state | `true`                  | On the input: focused (React Aria).                                           |
| `data-focus-visible`              | state | `true`                  | On the input: focused from the keyboard (React Aria).                         |
