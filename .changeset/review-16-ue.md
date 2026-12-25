---
'@flamboyantengineer/ui-components': patch
---

Charts: the table view stays as it is while the pointer moves over the plot, a focused value of a dense line chart is found at once, and a donut chart or a linked chart computes its drawing only for new data. A chart follows a set of hidden series the host changed in place, a zoom made while the plot is dragged stays, close values on a logarithmic axis keep apart however deep the zoom, and a linked chart reads a fixed window of samples again after it rolled in place.

`DiagramCanvas` keeps a zoom made while its background is dragged. `StateMachineGraph` and `StateMachineSequence` draw their states and transitions again only when they change.

`CodeEditor` stays quick with many problems, search matches or a long JSON text, does not draw again when it scrolls under an open completion list, and leaves Alt with a bracket key alone outside a Mac.

`RichTextEditor` inserts from the slash menu by key only once the menu is on screen, and typing no longer draws every toolbar button again.

`MessageComposer` reads the caret before it handles a key also inside a shadow root.

`QrCode` traces its modules again only for a new value or quiet zone.

`PdfViewer` keeps the travel of a slow wheel or trackpad pinch while the host draws it again, so the pinch reaches the next zoom level.
