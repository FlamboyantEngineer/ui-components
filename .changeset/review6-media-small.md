---
'@flamboyantengineer/ui-components': minor
---

`QrCode` takes `Barcode`'s shape: its root is a `<div>` image (the ref is an `HTMLDivElement`) holding the symbol's `<svg>` in a new `ui-qr-code__symbol` slot, and a value too long for any version publishes `data-invalid="length"`. `StateMachineSequence` gains `defaultSelectedKey` and `defaultSelectedTransitionKey`, so a sequence without an owner holds its own selections, and it measures its labels only when what it draws changes. `SignaturePad` writes its JSON form value only with a `name`, once per value. `MediaViewer`'s Download link opens in a new tab, so a file on another origin no longer navigates the page away.
