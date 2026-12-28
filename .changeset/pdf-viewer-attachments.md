---
'@flamboyantengineer/ui-components': minor
---

PDF Viewer opens the files a document carries. The sidebar gains an Attachments tab listing them with their descriptions and a Save button each, and files pinned to a page get a button over their pin. An attached PDF or picture opens in place of the pages, with a Back button; every other file, 3D models included, is drawn by the new `renderAttachment` prop, and `onAttachmentError` reports a file that cannot be read. The injected engine's document now also provides `getAttachments`, `getAttachmentContent` and `getAnnotationsByType`, which `pdfjs-dist` already has. New strings: `attachments`, `openAttachment`, `noPreview` and `backTo`.
