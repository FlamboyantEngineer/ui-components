# File Drop Overlay

Takes the files dropped anywhere on the window that no drop area in the page takes, and covers the page with a message while they are dragged over it, as an editor does for files dropped beside its panes. Drop areas, such as a [file upload](FILE-UPLOAD.md) zone or a composer, keep their own. The [File Drop Overlay lab](../labs/file-drop-overlay.html) shows it beside a drop area.

## UIC-FILE-DROP-OVERLAY-1 - Window drops

### UIC-FILE-DROP-OVERLAY-1.1 - Taking files

`FileDropOverlay` shall listen on the window while it is mounted and not `isDisabled`. A drag carrying files over the window that no element in the page took (an element takes it by preventing the default of its `dragover`, as every drop area does) shows the overlay and lets the drop happen there; a drop that no element took goes to `onDrop` with its files, in order, and the browser does not open them. A drag over a drop area hides the overlay, so the area shows its own, and the drop stays the area's. Dragging out of the window, ending the drag or dropping hides it. Drags without files are left alone.

Implementation: `src/components/file-drop-overlay/file-drop-overlay.tsx`, `src/components/file-drop-overlay/file-drop-overlay-hooks.ts`, `src/components/file-drop-overlay/index.ts`, `src/index.ts`
Verification: `src/components/file-drop-overlay/file-drop-overlay.test.tsx`

### UIC-FILE-DROP-OVERLAY-1.2 - Message

The overlay shall render a `ui-file-drop-overlay` root in a portal on the toast layer, a polite status that publishes `data-shown` while files are over the window and then holds `ui-file-drop-overlay__panel` with an optional `icon` (`ui-file-drop-overlay__icon`), the `message` (`ui-file-drop-overlay__message`) and an optional `description` (`ui-file-drop-overlay__description`). The reference stylesheet covers the window with the canvas color at 85% inside a success border, the message in the extra large size in the middle, the glyph over it in the success color and the description muted under it. It lets the pointer through, so a drop area under it still hears the drag.

Implementation: `src/components/file-drop-overlay/file-drop-overlay.tsx`, `labs/reference/file-drop-overlay.css`
Verification: `src/components/file-drop-overlay/file-drop-overlay.test.tsx`, `e2e/file-drop-overlay.spec.ts`

## Hooks

| Hook                                | Kind  | Values | Description                                       |
| ----------------------------------- | ----- | ------ | ------------------------------------------------- |
| `ui-file-drop-overlay`              | root  |        | The polite status that holds the overlay.         |
| `data-shown`                        | state | `true` | Files are dragged over the window.                |
| `ui-file-drop-overlay__panel`       | slot  |        | The cover over the page, while files are over it. |
| `ui-file-drop-overlay__icon`        | slot  |        | The glyph over the message.                       |
| `ui-file-drop-overlay__message`     | slot  |        | What a drop does.                                 |
| `ui-file-drop-overlay__description` | slot  |        | The muted words under the message.                |
