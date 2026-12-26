# Media Viewer

`MediaViewer` is a lightbox on the library's [Dialog](DIALOG.md) that shows one file of a set at a time (`MediaViewerItem`: an id, a URL, a name and optionally a MIME type, a text alternative, a caption, a thumbnail and a download URL). It draws images itself, fitted to the stage, with zoom through [Zoom Control](ZOOM-CONTROL.md), quarter turns and scrolling to pan, and hands other files, such as PDFs for the library's [PDF Viewer](PDF-VIEWER.md), to the caller's `renderItem`. The reader moves through the set with previous and next buttons, a thumbnail strip and the arrow keys.

## UIC-MEDIA-VIEWER-1 - Viewer

### UIC-MEDIA-VIEWER-1.1 - Lightbox

`MediaViewer` shall render a `Dialog` (root also `ui-media-viewer`) of size `full` with a `column` body, a close button and no action bar, whose title is the shown item's `name` and whose description is its `caption`. A name shows in a `bdi`, and shows and is spoken, on the stage, the thumbnails and Download too, as an attachment's is ([UIC-ATTACHMENT-1.3](ATTACHMENT.md#uic-attachment-13---file-chip)): without the characters that turn the direction of text. `isOpen`, `defaultOpen` and `onOpenChange` control it as they control the modal, and Escape closes it. A viewer with no items renders nothing, but the viewer itself holds its open state, not the modal: `defaultOpen` applies once, when the viewer mounts, so a closed viewer whose items empty and fill again stays closed, and an open one whose items empty shows again, still open and with no change reported, when items return.

Implementation: `src/components/media-viewer/media-viewer.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-1.2 - Moving through the set

`selectedKey` (controlled) or `defaultSelectedKey` (uncontrolled, defaulting to the first item) shall choose the shown item, and `onSelectionChange` receives the key of each item moved to. When the key names no item, as when the viewer started with no items, the first item is shown, and that item, kept by its `id`, stays shown while it is among the items: items added or reordered around it change nothing, and only when it goes does the first item take its place. This keeping is not a move: `onSelectionChange` receives nothing. With more than one item, the stage starts with a previous button (`ui-media-viewer__previous`, `chevron-left` glyph, `chevron-right` right to left, provider string `previous`) and ends with a next button (`ui-media-viewer__next`, `chevron-right`, `chevron-left` right to left, `next`), each disabled but focusable (`aria-disabled`) at its end of the set, so focus stays on a button that reaches the end, and the header shows the position (`ui-media-viewer__counter`, provider string `stepOfTotal`) in a polite live region. In the reference sheet a viewer narrower than 600 pixels keeps the title and Close on the header's first row and wraps the position, zoom, rotate and Download controls onto the rows below, inside its frame.

Implementation: `src/components/media-viewer/media-viewer.tsx`, `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/media-viewer-parts.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-1.3 - Thumbnails

With more than one item, the modal's footer shall hold a thumbnail strip (`ui-media-viewer__thumbnails`, a group named by the provider string `thumbnails`) with one `Button` per item (`ui-media-viewer__thumbnail`) named by the item's name and showing its `thumbnailUrl`, an image item's `src`, or else the glyph of its type (`ui-media-viewer__thumbnail-image`, `ui-media-viewer__thumbnail-icon`). The shown item's button carries `aria-current`; pressing a button shows its item, and pressing the shown item's button reports no selection change. A thumbnail image loads lazily (`loading="lazy"`, `decoding="async"`), so opening a large set requests only the thumbnails near the strip's view rather than every image, and those further along load as the strip scrolls to them; the shown image itself loads at once. A thumbnail image that fails to load, including before hydration, gives way to its type glyph; a new URL loads again, and a failure for a URL the button no longer shows changes nothing. Numeric and text item IDs with the same spelling retain distinct thumbnails and selection keys, including after reordering. The strip scrolls with the vertical wheel as well as natively, through the library's scroll-strip behaviour: while it overflows, the wheel over it moves it along its inline axis and never the page behind it, at its ends too. The reference stylesheet gives each thumbnail a fixed frame that centres and clips its preview or glyph, and gives the strip room for the frames, their selection and focus indicators and its scrollbar, so it never scrolls vertically.

Implementation: `src/components/media-viewer/media-viewer-parts.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-1.4 - Keyboard

Inside the viewer, Page Up and Page Down shall show the previous and next item, and so shall Arrow Left and Arrow Right (mirrored in a right-to-left locale), except while focus is in the viewport and the image is wider than it, when the arrows scroll the image; `+` (or `=`) and `-` zoom an image in and out by the zoom control's levels. Presses in a dialog, popover or menu that the shown file opened belong to that overlay. Presses with Control, Command or Alt, and presses inside an element that uses keys itself (an input, a text area, a select, a slider, or editable content with any `contenteditable` value but `false`), are left alone. A focused document (`role="document"`) rendered inside the viewer keeps its own keys, including native scrolling and PDF page turns. Focus on the outer viewport keeps the file navigation shortcuts available.

Implementation: `src/components/media-viewer/media-layout.ts`, `src/components/media-viewer/media-viewer.tsx`, `src/components/dialog/dialog-surface.tsx`, `src/utils/is-editable-target.ts`
Verification: `src/components/media-viewer/media-layout.test.ts`, `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

## UIC-MEDIA-VIEWER-2 - Images

### UIC-MEDIA-VIEWER-2.1 - Fit, zoom and pan

An image item (type `image/*`, or no type) shall draw as an `<img>` (`ui-media-viewer__image`) inside a canvas (`ui-media-viewer__canvas`) inside the viewport (`ui-media-viewer__viewport`). Once the image has loaded, at 100% it fits inside the viewport's content box as it is with no scrollbar showing (`useElementSize` box `scrollbar-free`) and is never drawn larger than its own size, so the scrollbars of a zoomed image never resize the fit and the image keeps one size rather than flickering between two; the header's `ZoomControl` (`ui-media-viewer__zoom`) scales that fit. The zoom control has no reset button unless `showZoomReset` asks for one, which returns to `defaultZoom`. The canvas takes the turned image's size and the image is centred in it, both with functional inline sizes and positions (`layoutMedia`), so a zoomed image larger than the viewport scrolls to pan. The zoom control, keyboard and controlled zoom preserve the point at the viewport's centre as far as the new scroll bounds allow. The zoomable viewport shared with [Image Hotspots](IMAGE-HOTSPOTS.md) (`useZoomViewport`) captures that point before resizing, even when a pan and a zoom out happen in one frame. Wheel zoom uses the pointer instead (UIC-MEDIA-VIEWER-2.5), and a pending refresh restores its saved centre first (UIC-MEDIA-VIEWER-2.7).

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/utils/layout-media.ts`, `src/utils/use-zoom-viewport.ts`, `src/components/media-viewer/media-viewer-parts.tsx`
Verification: `src/utils/layout-media.test.ts`, `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`, `e2e/media-viewer-scrollbars.spec.ts`, `e2e/media-viewer-refresh.spec.ts`

### UIC-MEDIA-VIEWER-2.2 - Rotate

The header's rotate button (`ui-media-viewer__rotate`, `rotate` glyph, an arrow turning up and to the right, provider string `rotateClockwise`) shall turn an image a quarter turn clockwise; a sideways image fits and scrolls by its turned size.

Implementation: `src/components/media-viewer/media-viewer.tsx`, `src/utils/layout-media.ts`, `src/core/glyphs.tsx`
Verification: `src/utils/layout-media.test.ts`, `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-2.3 - A fresh view per item

Moving to another item shall show it unturned and at `defaultZoom` (100% by default) while the zoom is uncontrolled.

Implementation: `src/components/media-viewer/media-viewer.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`

### UIC-MEDIA-VIEWER-2.4 - Loading and failure

While the shown image loads, the canvas shall also hold a `ui-media-viewer__loading` notice with the provider string `loading`, which a visually hidden `role="status"` that stays with the stage reads out for each image, and the zoom control, the rotate button and the `+` and `-` keys are disabled until it has loaded; closing, moving through the set and downloading stay available. An image that fails to load (an error, or a response that decodes to no pixels) is replaced by a `ui-media-viewer__error` alert with the type glyph, the provider string `imageLoadFailed` with the item's name, and a Retry button (`ui-media-viewer__retry`, provider string `retry`) that requests it again. `onImageError` receives the item, so the caller can give it a fresh `src`. Pressing Retry transfers focus from the button to the viewport before the button leaves. Each request starts from loading when the viewer opens, the reader moves to the image, its `src` changes, or the reader retries. Earlier attempts cannot change the active request or report a failure. The stage publishes the request's state in `data-status` (`loading`, `loaded`, `failed`; `loaded` for a file that is not an image).

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/use-image-request.ts`, `src/components/media-viewer/media-viewer.tsx`, `src/components/media-viewer/media-viewer-parts.tsx`, `src/core/strings/media.ts`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-2.5 - Wheel and pinch zoom

With `zoomsOnWheel`, the vertical wheel over the viewport, and a touchpad pinch (which the browser reports as the wheel with Control), shall step a loaded image's zoom through the zoom control's levels, up zooming in: one mouse notch (a pixel delta of 50 or more, or any line or page delta) is one level, and smaller touchpad deltas add up to one level, a change of direction starting afresh. The viewer cancels those wheel events, so the viewport does not scroll and the browser does not zoom the page, also while the image loads, when they step nothing. A mostly sideways wheel without Control is left to the browser, so it still pans. Once the zoomed image is larger than the viewport, the point of the image under the pointer stays under it. Without `zoomsOnWheel`, and for files the caller renders, the wheel is the browser's.

Implementation: `src/utils/use-zoom-viewport.ts`, `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/media-viewer.tsx`, `src/utils/use-wheel-steps.ts`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-2.6 - Controlled zoom

`zoom` (controlled, in percent of the fit) or `defaultZoom` (uncontrolled, `100` by default) shall set the image's zoom, and `onZoomChange` receives every zoom the reader asks for, from the zoom control, the `+` and `-` keys or the wheel. Moving to another item from the viewer's buttons, keys or thumbnails asks for `defaultZoom` when the zoom is elsewhere; a controlled zoom shows only what `zoom` says.

Implementation: `src/components/media-viewer/use-media-view.ts`, `src/components/media-viewer/media-viewer.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`

### UIC-MEDIA-VIEWER-2.7 - Refreshing the shown image

Changing `src` for the same typed image `id` while the viewer is open shall retain the zoom, rotation and last decoded canvas dimensions during loading. The reference stylesheet keeps the loading status in view while panned. On success the point at the viewport's centre, measured as a fraction across and down the turned canvas, stays at its centre as far as the new scroll bounds allow. This preserves the pan exactly for unchanged dimensions. A failed refresh retains that point for Retry or a replacement URL. Only the latest request can apply new dimensions. Moving to a different item or closing discards the pending restoration. If a same-item refresh disables the focused zoom or rotate control, focus moves to the named viewport without scrolling. Other controls retain focus. Zoom and rotation become available again after loading succeeds.

For example, render `<MediaViewer items={[{ id, name, src: latestUrl }]} isOpen />` as the URL changes. Keep the same `id` for revisions and give a different image a new `id`. The caller can drop the separately staged URL, scroll snapshot and image-load observer. See [the integration example](../docs/COMPONENT-INTEGRATIONS.md#keep-the-same-image-in-view).

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/use-image-request.ts`, `src/utils/use-zoom-viewport.ts`, `src/components/media-viewer/media-viewer-parts.tsx`, `src/utils/use-focus-recovery.ts`, `labs/reference/media-viewer.css`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer-refresh.spec.ts`

## UIC-MEDIA-VIEWER-3 - Other files

### UIC-MEDIA-VIEWER-3.1 - Caller rendering

An item that is not an image shall show what `renderItem` returns for it (`ui-media-viewer__content`), such as a `PdfViewer`, without the zoom and rotate controls. The stage publishes `data-kind`: `image` or `file`. Each item's rendering is its own: the content boundary is keyed by the item's typed id (numeric `1` and text `"1"` differ), so state the caller's rendering holds stays with its item through re-renders and changes to the item's other fields, and starts afresh when another item shows; coming back to an item renders it afresh too. When the reader moves to another item while focus is inside the rendering being replaced, focus moves to the viewport first, so it stays in the viewer.

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/media-viewer-parts.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-3.2 - Fallback

When `renderItem` is missing or returns nothing for such an item, the viewport shall show the glyph of its type (`ui-media-viewer__fallback-icon`) and the provider string `previewUnavailable` (`ui-media-viewer__fallback`).

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/core/strings.ts`
Verification: `src/components/media-viewer/media-viewer.test.tsx`

## UIC-MEDIA-VIEWER-4 - Accessibility and hooks

### UIC-MEDIA-VIEWER-4.1 - Named stage and focus

The viewport shall be a focusable group named by the provider string `mediaStage` with the item's name, which takes focus when the viewer opens, so the arrow keys work at once and a zoomed image scrolls from the keyboard. The viewport also takes over for a focused control disabled by an image refresh (UIC-MEDIA-VIEWER-2.7). An image is named by its `alt`, else its `name`; the thumbnails' images and glyphs are decorative, since their buttons are named.

Implementation: `src/components/media-viewer/media-stage.tsx`, `src/components/media-viewer/media-viewer.tsx`, `src/components/media-viewer/media-viewer-parts.tsx`, `src/utils/use-focus-recovery.ts`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`, `e2e/media-viewer-refresh.spec.ts`

### UIC-MEDIA-VIEWER-4.2 - Download

An item with a `downloadUrl` shall offer a Download button when `onDownload` is supplied. Pressing the button calls the handler with the currently shown item’s key. The button uses the same slot, glyph and accessible name as the link. Without `onDownload`, an item with a `downloadUrl` offers a Download link in the header (`ui-media-viewer__download`, a `Link` with the `download` glyph named by the provider string `downloadFile`) that downloads it under the item's name. The link opens in a new tab (`target="_blank"`, with the Link's `noopener` and `noreferrer`): a browser ignores `download` for a file on another origin and follows the link, which would otherwise leave the page; a same-origin file still downloads.

Implementation: `src/utils/download-link.tsx`, `src/components/media-viewer/media-viewer-parts.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`, `e2e/media-viewer.spec.ts`

### UIC-MEDIA-VIEWER-4.3 - Hooks and caller attributes

`MediaViewer` shall carry the hooks below and put the caller's `className`, `id` and `data-*` attributes on the modal's root.

Implementation: `src/components/media-viewer/media-viewer.tsx`
Verification: `src/components/media-viewer/media-viewer.test.tsx`

## Hooks

| Hook                               | Kind  | Values                        | Description                                                     |
| ---------------------------------- | ----- | ----------------------------- | --------------------------------------------------------------- |
| `ui-media-viewer`                  | root  |                               | The modal's overlay (also `ui-dialog`).                         |
| `ui-media-viewer__stage`           | slot  |                               | The previous button, the viewport and the next button.          |
| `ui-media-viewer__previous`        | slot  |                               | The previous button (also `ui-button`).                         |
| `ui-media-viewer__next`            | slot  |                               | The next button (also `ui-button`).                             |
| `ui-media-viewer__viewport`        | slot  |                               | The focusable area that holds the item and scrolls.             |
| `ui-media-viewer__canvas`          | slot  |                               | The box of the turned image; sized inline once the image loads. |
| `ui-media-viewer__image`           | slot  |                               | The image; sized, centred and turned inline.                    |
| `ui-media-viewer__content`         | slot  |                               | The caller's rendering of a file that is not an image.          |
| `ui-media-viewer__loading`         | slot  |                               | The notice shown while the image loads.                         |
| `ui-media-viewer__error`           | slot  |                               | The alert that replaces an image that failed to load.           |
| `ui-media-viewer__retry`           | slot  |                               | The error's Retry button (also `ui-button`).                    |
| `ui-media-viewer__fallback`        | slot  |                               | Stands in for a file without a rendering.                       |
| `ui-media-viewer__fallback-icon`   | slot  |                               | The fallback's type glyph (also `ui-icon`).                     |
| `ui-media-viewer__counter`         | slot  |                               | The position in the set.                                        |
| `ui-media-viewer__zoom`            | slot  |                               | The zoom control (also `ui-zoom-control`).                      |
| `ui-media-viewer__rotate`          | slot  |                               | The rotate button (also `ui-button`).                           |
| `ui-media-viewer__download`        | slot  |                               | The Download link or button (`ui-link` or `ui-button`).         |
| `ui-media-viewer__thumbnails`      | slot  |                               | The thumbnail strip.                                            |
| `ui-media-viewer__thumbnail`       | slot  |                               | One thumbnail button (also `ui-button`).                        |
| `ui-media-viewer__thumbnail-image` | slot  |                               | A thumbnail's image.                                            |
| `ui-media-viewer__thumbnail-icon`  | slot  |                               | A thumbnail's type glyph (also `ui-icon`).                      |
| `data-kind`                        | state | `image`, `file`               | On the stage: whether the viewer draws the item as an image.    |
| `data-status`                      | state | `loading`, `loaded`, `failed` | On the stage: where the shown image's request stands.           |
