---
'@flamboyantengineer/ui-components': minor
---

Package entry points follow one rule. A new `./utils` entry is the one home of the utilities and shared hooks; `./core` no longer re-exports `copyText`, `copyRichText`, `copyImage`, `getColorIndex`, `placeColorIndexes`, `isComposingKey`, `useResizeObserver` or the storage codecs (`createJsonCodec`, `createListCodec`, `booleanCodec`, `numberCodec`, `keyCodec`, `keyListCodec`). Secondary entries that load as much as their folder are removed: `./badge/status-light` (use `./badge`), `./dialog/controller` (use `./dialog`), `./tooltip/truncation` (use `./tooltip`), `./hover-card/preview` (use `./hover-card`) and `./radio-group` (use `./choice-group`). `./select` is renamed `./select-field/composed`.
