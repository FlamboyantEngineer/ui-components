---
'@flamboyantengineer/ui-components': minor
---

Merge View: `defaultResolutions` and `onChange` are gone. Read the merged text when it is needed with `getMergeViewResult`, which takes the `resolutions` that `onResolutionsChange` reports, and hand stored choices to `resolutions`.

Redline Compare: `defaultDecisions` is gone; hand stored decisions to `decisions`.

File Upload: `filesLabel` is gone. `*/*` in `acceptedFileTypes` takes any file, there and in the File Field and the Comment Composer.

Find Bar and Search Pane: `emptyNavigation` and the type `FindBarEmptyNavigation` are gone; the arrows stay in place, disabled, while there is no match.

Timeline and Dashboard Grid: Escape during a drag puts the item or tile back and no longer closes the dialog around it. A dashboard drag that loses its pointer is abandoned, and `data-moving` starts when the drag reaches another cell.

Timeline: the table loads when the table view is first shown, which takes about 40% off the download of a page that shows only the chart. Until it has loaded the root is empty with `aria-busy`.

Date Time Field, Relative Date Field and Select Field: a calendar or list closed by a lock stays closed when the lock ends.

PDF Viewer: above 100 pages, only the page thumbnails near the view are in the page, so opening the sidebar and turning a page no longer slow down with the length of the document. The list then carries `data-virtualized`, and its layout keeps 12 pixels around the thumbnails and 8 between them: give `.ui-pdf-viewer__thumbnails[data-virtualized]` no padding of its own.

Attachment: the download link always opens in a new tab when the browser does not download it, and holds the new-tab glyph that the Link component draws; hide `.ui-link__external-icon` in it as in the File Field.

Carousel: a mouse drag in a carousel that swipes selects no text in any direction.
