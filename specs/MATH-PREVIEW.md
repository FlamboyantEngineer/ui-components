# Math Preview

`MathPreview` typesets LaTeX source as MathML, and `MathField` pairs a source editor with a live preview. They load from their own entry point, `@flamboyantengineer/ui-components/math-preview`, and typeset with [KaTeX](https://katex.org), an optional peer that the default renderer imports the first time it typesets; the package root does not export them, so hosts that use no math need no KaTeX. A host may pass its own `renderer`, or set one for every math component and Markdown comment through the provider's `renderMath` ([UIC-PROVIDER-9.1](PROVIDER.md#uic-provider-91---math-renderer)), which `MathPreview` and `MathField` use before KaTeX. The host owns inserting math into a document, its transactions, equation numbering, storing the source and its dialogs.

## UIC-MATH-PREVIEW-1 - Preview

### UIC-MATH-PREVIEW-1.1 - Typesetting

`MathPreview` shall render a `<span>` (`ui-math-preview`) that publishes `data-display` (`inline` by default, or `display`) and `data-status`: `empty` for blank source, `pending` while the renderer works, `ready` with the math in `ui-math-preview__math`, and `invalid` when the source does not typeset. Display math is a MathML `<math display="block">`; inline math sits in its line of text. While the math is wider than the `ui-math-preview__math` box, the box publishes `data-overflowing` and takes keyboard focus (`tabindex="0"`), so a reader can scroll it from the keyboard; the width is measured again when the box resizes, its content changes or the document's fonts finish loading, height never counts, and math in a message or a comment follows the same rule; the reference sheet scrolls such math sideways inside the box rather than letting it spill past, and keeps inline math on its line's baseline. While nothing has typeset yet, `ui-math-preview__pending` holds the provider string `mathPending`.

Implementation: `src/components/math-preview/math-preview.tsx`, `src/components/math-preview/math-slot.tsx`, `src/components/math-preview/math-render.ts`, `src/utils/math-text.tsx`, `src/utils/use-scroll-overflow.ts`
Verification: `src/components/math-preview/math-preview.test.tsx`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-1.2 - Invalid source

A source that does not typeset shall show the provider string `mathInvalid` in `ui-math-preview__error`, then the renderer's message, the reason, in `ui-math-preview__detail`, then the source as written in `ui-math-preview__source`, which carries `dir="ltr"` so it keeps its order on a right-to-left page; a host replaces the fixed message through the provider's strings. A source longer than `maxLength` characters (10000 by default) is not typeset; its error is the provider string `mathTooLong`. A source that is too long shows no detail. A renderer that throws or rejects shows its error's message as the detail.

Implementation: `src/components/math-preview/math-preview.tsx`, `src/components/math-preview/math-render.ts`
Verification: `src/components/math-preview/math-preview.test.tsx`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-1.3 - Latest source wins

Each new source or display, and each new renderer of the provider ([UIC-PROVIDER-9.1](PROVIDER.md#uic-provider-91---math-renderer)), shall typeset again. Returning to an earlier source starts a new pending request, even when its previous math is still visible. An answer for an older source, or one that arrives after unmounting, is dropped, so out-of-order answers never replace a newer preview. While newer source typesets, the last typeset math stays shown and the root publishes `data-stale="true"`. Each preview holds its own state, so several on a page are independent.

Implementation: `src/components/math-preview/math-render.ts`
Verification: `src/components/math-preview/math-preview.test.tsx`

### UIC-MATH-PREVIEW-1.4 - Safe rendering

A renderer (`MathRenderer`) shall turn source into `{ ok: true, mathml }` or `{ ok: false, message }`, and the preview renders the markup only through an allow-list: MathML Core elements (`math`, `mrow`, `mi`, `mn`, `mo`, `mfrac`, `msqrt`, `mtable` and the rest of the presentation set, `semantics` and `annotation`) and their presentation attributes become React elements. Only the markup's first `<math>` element is drawn, so a `<math>` nested in another draws once, inside its parent. Any other element is dropped with its content, and so are other attributes, including `href`, `style`, `class` and event handlers; `mathcolor` and `mathbackground` take color names or hex values only. There is no raw-markup escape hatch. The default renderer, `renderKatexMath`, typesets to MathML only with KaTeX's `trust` off, so `\href`, `\url`, `\includegraphics` and HTML commands render nothing active and show as their source in the text color, and bounds sizes (`maxSize` 50 em) and macro expansions (`maxExpand` 500) so a short source cannot grow without end.

Implementation: `src/components/math-preview/math-markup.tsx`, `src/components/math-preview/katex-renderer.ts`
Verification: `src/components/math-preview/math-markup.test.tsx`, `src/components/math-preview/katex-renderer.test.ts`

### UIC-MATH-PREVIEW-1.5 - Entry point and caller attributes

The math components and `sanitizeMathMarkup` and `renderMathElement` shall load only from the `math-preview` entry point, which alone imports KaTeX, and only when the default renderer first typesets. `MathPreview` appends the caller's `className` and forwards `id`, `ref` and caller `data-*` attributes to its root.

Implementation: `src/components/math-preview/index.ts`, `package.json`
Verification: `test/package.test.ts`, `src/components/math-preview/math-preview.test.tsx`

## UIC-MATH-PREVIEW-2 - Math field

### UIC-MATH-PREVIEW-2.1 - Source and preview

`MathField` shall render a `Field` whose root also carries `ui-math-field` and publishes `data-display` (`inline` by default, as `MathPreview`) and `data-status`. Its control is a `CodeEditor` surface (`ui-math-field__editor`) without line numbers that wraps long lines and highlights commands, braces, scripts and digits; below it a group named by the provider string `mathPreview` (`ui-math-field__preview`) holds a `ui-math-preview` of the source, which describes the editor. Typing, deleting and input-method composition happen in the editor alone: the preview never changes the source, the caret, the selection or focus.

Implementation: `src/components/math-preview/math-field.tsx`
Verification: `src/components/math-preview/math-field.test.tsx`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-2.2 - Commit, restore and errors

The source shall follow the field's value contract (`value`/`defaultValue`/`committedValue` with `onChange` and `onCommit`, UIC-FIELD-1). Enter breaks the line; focus leaving the field commits, and Escape on a changed source restores the committed source and goes no further, unless an input method is composing. When the source does not typeset, `mathInvalid` and the reason are announced through a visually hidden status (`ui-math-field__status`, `role="status"`). `isReadOnly` and `isDisabled` lock the editor as for every field.

Implementation: `src/components/math-preview/math-field.tsx`
Verification: `src/components/math-preview/math-field.test.tsx`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-2.3 - Editing in place

So that a host can edit math where it stands in a document (a rich-text editor's node view) rather than in a dialog, `MathField` shall take focus on mount only with `autoFocus`, and `controlRef.focus()` (UIC-FIELD) focuses its editor on demand. With `onSubmit`, the submit key commits the source and calls `onSubmit` with it, changed or not, and goes no further, unless it confirms an input method candidate: inline math (`display="inline"`) is then a one-line editor whose Enter submits, while display math keeps Enter for line breaks and submits on Ctrl or Cmd with Enter. With `onCancel`, Escape restores a changed source, calls `onCancel` and goes no further, even when the source is unchanged. `display="inline"` previews the source as inline math. A host that listens for keys on an ancestor still sees the editor's native events, so a node view stops them itself (for example through its own event filter).

Implementation: `src/components/math-preview/math-field.tsx`
Verification: `src/components/math-preview/math-field.test.tsx`

## UIC-MATH-PREVIEW-3 - Math without React

### UIC-MATH-PREVIEW-3.1 - Sanitizing markup

`sanitizeMathMarkup(markup, ownerDocument)` shall parse MathML markup as an inert HTML document and return its first `<math>` element (never one nested in another, and the same element `MathPreview` draws) rebuilt in `ownerDocument` through the allow-list of UIC-MATH-PREVIEW-1.4, as a detached MathML element; it returns `null` when the markup holds no math or no HTML parser is available. It needs no React, so a host can insert math into its own DOM.

Implementation: `src/components/math-preview/math-sanitize.ts`
Verification: `src/components/math-preview/math-element.test.ts`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-3.2 - Typesetting to an element

`renderMathElement(source, { displayMode, renderer, ownerDocument })` shall typeset the source with `renderer` (`renderKatexMath` by default) and answer `{ ok: true, element }` with the sanitized element, or `{ ok: false, message }`. It never throws: invalid source answers the renderer's message, a renderer that throws or rejects answers its error's message, and so does the default renderer when KaTeX is not installed. It needs no React.

Implementation: `src/components/math-preview/math-element.ts`
Verification: `src/components/math-preview/math-element.test.ts`, `e2e/math-preview.spec.ts`

## UIC-MATH-PREVIEW-4 - Copying math

So that a host can offer Copy equation, Copy LaTeX and Copy as image for math it shows, the `math-preview` entry shall export copy helpers that need no React and no KaTeX. The LaTeX source copies as plain text through `copyText` (UIC-CLIPBOARD-1.1).

### UIC-MATH-PREVIEW-4.1 - Copying an equation

`mathMarkup(math, source)` shall answer the `<math>` element as standalone MathML markup in the MathML namespace, its attributes and content kept; when `source` is given and the math carries no `application/x-tex` annotation, its content is wrapped in `semantics` with `source` as that annotation. `copyMath(math, { source, ...options })` copies that markup as both the HTML and the plain text through `copyRichText` (UIC-CLIPBOARD-1.3), so word processors that read MathML from either format paste an equation, and an editor that reads the TeX annotation gets the source back.

Implementation: `src/components/math-preview/math-copy.ts`
Verification: `src/components/math-preview/math-copy.test.ts`

### UIC-MATH-PREVIEW-4.2 - Copying an equation as an image

`copyMathImage(drawing, options)` shall copy math's SVG drawing as a PNG through `drawSvgImage` and `copyImage` (UIC-CLIPBOARD-1.7, 1.8), with the HTML image shown at the drawing's size, its ink black (`#000000`) on a transparent ground unless `color` or `background` say otherwise, so the image reads on a white page whatever theme the reader sees the math in. `width`, `height` and `scale` size the image, and the copy runs in the drawing's window. With `source`, the math stays recoverable: the PNG carries the LaTeX as the text chunk `LaTeX`, and `LaTeX display` with the value `display` for display math (`display: true`), and the HTML image carries it as `alt` and `data-latex`, with `data-math-display="display"` for display math.

Implementation: `src/components/math-preview/math-copy.ts`
Verification: `src/components/math-preview/math-copy.test.ts`, `e2e/math-preview.spec.ts`

### UIC-MATH-PREVIEW-4.3 - Math back from an image

`readMathImage(image)` shall resolve `{ source, display }` for a PNG that carries the `LaTeX` text chunk `copyMathImage` writes (UIC-MATH-PREVIEW-4.2), `display` true when its `LaTeX display` chunk says `display`, and `null` for any other image, so a host can paste or drop such an image as math rather than as a picture.

Implementation: `src/components/math-preview/math-copy.ts`
Verification: `src/components/math-preview/math-copy.test.ts`

## Hooks

| Hook                       | Kind      | Values                                 | Description                                              |
| -------------------------- | --------- | -------------------------------------- | -------------------------------------------------------- |
| `ui-math-preview`          | root      |                                        | The preview.                                             |
| `ui-math-preview__math`    | slot      |                                        | The typeset MathML.                                      |
| `ui-math-preview__pending` | slot      |                                        | The note shown before anything has typeset.              |
| `ui-math-preview__error`   | slot      |                                        | That the source does not typeset, or is too long.        |
| `ui-math-preview__detail`  | slot      |                                        | The renderer's reason, after the error.                  |
| `ui-math-preview__source`  | slot      |                                        | The source as written, after an error.                   |
| `ui-math-field`            | root      |                                        | The math field (also `ui-field`).                        |
| `ui-math-field__editor`    | slot      |                                        | The source editor (also `ui-code-editor`).               |
| `ui-math-field__preview`   | slot      |                                        | The group holding the field's preview.                   |
| `ui-math-field__status`    | slot      |                                        | The visually hidden announcement of a typesetting error. |
| `data-display`             | attribute | `inline`, `display`                    | On a preview or field root: how the math is set.         |
| `data-status`              | attribute | `empty`, `pending`, `ready`, `invalid` | On a preview or field root: where the preview stands.    |
| `data-stale`               | state     | `true`                                 | On a preview: the math shown is for older source.        |
| `data-overflowing`         | state     | `true`                                 | On the math: it is wider than its box.                   |
