# Clipboard

Copy utilities in `src/utils/clipboard.ts`. They use the asynchronous Clipboard API and fall back to a selection copy where that API is missing (insecure origins, older browsers) or refuses. Callers show their own success or failure feedback from the result, or keep it for a while with `useClipboard` (`src/utils/use-clipboard.ts`), which [Copy Button](COPY-BUTTON.md) builds on.

## UIC-CLIPBOARD-1 - Copying

### UIC-CLIPBOARD-1.1 - Plain text

`copyText` shall write its text, whitespace included, through the clipboard's `writeText` (`navigator.clipboard` unless `clipboard` is given) and resolve true only after the write succeeds. Empty text resolves false without writing.

Implementation: `src/utils/clipboard.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.2 - Selection fallback

When the Clipboard API is missing or refuses, `copyText` shall copy through a temporary, off-screen and hidden buffer that it selects before running the browser's copy command, supplying the exact text to the copy event. It removes the buffer, restores the previous selection and focus, and resolves with the command's result. `fallback: false` turns the fallback off, and without a document it resolves false.

Implementation: `src/utils/clipboard.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.3 - Rich text

`copyRichText` shall write plain text and HTML together through `ClipboardItem` and resolve `rich`. Without `ClipboardItem` support it writes the plain text and resolves `text`; a refused rich write resolves `failed` unless `fallbackOnRichFailure` is set, which writes the plain text instead. When no Clipboard API write succeeds, the selection fallback supplies both formats and resolves `rich`, or `failed` when it cannot copy.

Implementation: `src/utils/clipboard.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.4 - Withdrawn copies

With `signal`, `copyText` and `copyRichText` shall start no new write after cancellation, including an initial write, the plain text fallback after a rich refusal and a selection fallback. A cancelled attempt resolves false or `failed` unless a write already submitted to the browser succeeds.

Implementation: `src/utils/clipboard.ts`
Verification: `src/utils/clipboard.test.ts`, `e2e/copy-button.spec.ts`

### UIC-CLIPBOARD-1.5 - The owner's window

With `owner`, such as the pressed element, `copyText` and `copyRichText` shall copy in the window and document that node belongs to: its window's `navigator.clipboard` and `ClipboardItem` are the defaults, and the selection fallback places its buffer in, selects in and runs the copy command on its document. A copy pressed in a popup window or frame, rendered there through a portal host, so writes from the document holding focus and user activation. Without `owner` they use the script's own window and document. `useClipboard`'s `copy(text, owner)` passes `owner` on, and `CopyButton`, the chat message Copy action and the PDF viewer's Copy pass the pressed element or the selection.

Implementation: `src/utils/clipboard.ts`, `src/utils/use-clipboard.ts`, `src/components/copy-button/copy-button.tsx`, `src/components/chat/message-commands.ts`, `src/components/pdf-viewer/use-pdf-context-menu.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.6 - Entry

`copyText` and `copyRichText`, with their option and result types, shall be exported from the `./utils` entry, the one home of the library's utilities, as well as from the package root, so a library that copies with them imports them without the root entry.

Implementation: `src/core/index.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.7 - Images

`copyImage(image, options)` shall write one image through `ClipboardItem`, typed as the blob's type even when it came from another window, or `image/png` while the image is a promise, and resolve true once the write succeeds. With `size`, the same item also holds an HTML `<img>` of the image (a `data:` URL) shown at that size in CSS pixels, with `alt` as its text alternative and `attributes` as more attributes (lowercase names only), so editors that paste HTML show a high-density image at its intended size; browsers re-encode a copied PNG and drop any density it records. It builds the clipboard item at once around a pending image, so a browser that takes only writes started during the user's press takes an image still being drawn. It resolves false without the asynchronous Clipboard API or `ClipboardItem`, once `signal` is aborted, when an image or HTML representation fails or when the write is refused; the selection fallback cannot copy images. It takes `owner` as UIC-CLIPBOARD-1.5 describes and is exported from `./utils` and the package root.

Implementation: `src/utils/clipboard.ts`, `src/core/index.ts`
Verification: `src/utils/clipboard.test.ts`

### UIC-CLIPBOARD-1.8 - Drawing an SVG as an image

`drawSvgImage(svg, options)` shall resolve a PNG of the SVG element alone at `width` by `height` CSS pixels (its drawn size by default, else its `width` and `height` attributes) times `scale` (2 by default), with `currentColor` painted in `color` (the element's computed color by default) over `background` (transparent by default), carrying each `text` entry as a PNG text chunk (UIC-CLIPBOARD-1.9). It rejects when the element has no size or the browser cannot decode, paint or encode it. Page styles do not reach the drawing; only its own attributes paint it. It is exported from the package root.

Implementation: `src/utils/svg-image.ts`
Verification: `src/utils/svg-image.test.ts`, `e2e/math-preview.spec.ts`

### UIC-CLIPBOARD-1.9 - Text inside a PNG

`withPngText(png, entries)` shall resolve the PNG with each entry as an uncompressed international text chunk (`iTXt`, UTF-8) right after its header chunk, its keyword the entry's key; keys that are not 1 to 79 printable ASCII characters are left out, and a blob that is not a PNG comes back unchanged. `readPngText(image)` resolves the text of the image's `tEXt` and uncompressed `iTXt` chunks by keyword, including initial U+FEFF characters in the text and names inherited by ordinary objects such as `__proto__`, and an empty record for an image without them or a blob that is not a PNG. Both are exported from the package root. Browsers re-encode a PNG written to the system clipboard and drop its text chunks, so text that must survive a copy also goes in the HTML image (UIC-CLIPBOARD-1.7).

Implementation: `src/utils/png-text.ts`
Verification: `src/utils/png-text.test.ts`

## UIC-CLIPBOARD-2 - Copy feedback

### UIC-CLIPBOARD-2.1 - Copied state with a timeout

`useClipboard({ feedbackDuration })` shall return `copy(text)`, which copies with `copyText` (taking its `clipboard` and `fallback` options) and resolves whether the text reached the clipboard, and `status`: `copied` after a successful copy, until `feedbackDuration` milliseconds (2000 by default) after the latest requested copy settles, then `idle`. When copies overlap, only the latest requested copy changes feedback; every copy still resolves its own result. A new copy restarts the timeout when it settles, and `reset()` returns to `idle` at once, preventing any pending copy from restoring feedback.

Implementation: `src/utils/use-clipboard.ts`, `src/utils/copy-timeout.ts`
Verification: `src/utils/use-clipboard.test.ts`, `src/components/copy-button/copy-button.test.tsx`

### UIC-CLIPBOARD-2.2 - Refused copies and unmounting

A copy that does not reach the clipboard shall set `status` to `failed` for the same timeout. Unmounting clears the pending timeout, and a copy that settles after unmounting changes nothing.

Implementation: `src/utils/use-clipboard.ts`
Verification: `src/utils/use-clipboard.test.ts`

### UIC-CLIPBOARD-2.3 - Superseded copies

Each `copy` shall withdraw the copy requested before it (UIC-CLIPBOARD-1.4), as `reset()` and unmounting withdraw a pending one, so a superseded copy whose asynchronous write is refused never falls back to a selection copy that would overwrite the newer text, whichever settles first. It still resolves its own result, false when refused, and changes no status or timer. The latest copy keeps its fallback.

Implementation: `src/utils/use-clipboard.ts`
Verification: `src/utils/use-clipboard.test.ts`
