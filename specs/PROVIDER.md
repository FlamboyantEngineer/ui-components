# Provider

`UiProvider` supplies the services components need from their host: glyphs, text, locale, link rendering, storage and the clock, and tells the host which interactive overlays are open. The library never reaches host services any other way. Every component works without a provider.

## UIC-PROVIDER-1 - Defaults

### UIC-PROVIDER-1.1 - Working without a provider

A component rendered with no `UiProvider` above it shall work with the defaults: the built-in glyphs, English text, plain anchor links and in-memory storage.

Implementation: `src/core/provider.tsx`, `src/core/glyphs.tsx`, `src/core/strings.ts`, `src/core/storage.ts`
Verification: `src/core/provider.test.tsx`

### UIC-PROVIDER-1.2 - Nested providers

A provider inside another shall merge its glyphs and messages over its parent's and replace the parent's link renderer and storage only when it sets them.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`, `e2e/provider.spec.ts`

### UIC-PROVIDER-1.3 - Independent services

A provider shall publish each service that changes on its own (glyphs, text with its locale, the link renderer, the router, storage and the clock) separately, so that changing one option re-renders only the components reading that service: a new storage adapter or clock leaves glyph-only and text-only components alone, while a change of messages or locale reaches every text consumer. A parent render that changes no service re-renders no consumer, and nested merges, router inheritance and hydration behave as with one service.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider-subscriptions.test.tsx`, `e2e/provider.spec.ts`

## UIC-PROVIDER-2 - Glyphs

### UIC-PROVIDER-2.1 - Built-in glyphs

The library shall draw its built-in glyphs (`chevron-down`, `chevron-up`, `chevron-left`, `chevron-right`, `chevron-double-left`, `chevron-double-right`, `arrow-up`, `arrow-down`, `arrow-left`, `arrow-right`, `close`, `check`, `menu`, `more`, `more-vertical`, `sort-ascending`, `sort-descending`, `sort-none`, `expand`, `collapse`, `search`, `info`, `warning`, `error`, `success`, `help`, `plus`, `minus`, `undo`, `redo`, `restore`, `refresh`, `edit`, `save`, `delete`, `calendar`, `drag-handle`, `upload`, `folder`, `users`, `fit-width`, `fit-page`, `eye-dropper`, `eye`, `eye-slash`, `scrub`, `copy`, `link`, `external-link`, `sidebar`, `filter`, `offline`, `lock`, `emoji`, `bell`, `clock`, `history`, `envelope`, `envelope-open`, `send`, `stop`, `download`, `rotate`, `document`, `image`, `audio`, `file-pdf`, `archive-box`, `film`, `star`, `adjustments`, `move`, `table`, `resize`, `formula`, `play`, `pause`, `backward`, `forward`, `play-circle`, `arrow-path-rounded-square`, `turn-counterclockwise`, `turn-clockwise`, `paragraph`, `bold`, `italic`, `underline`, `strikethrough`, `code`, `code-block`, `heading-1`, `heading-2`, `heading-3`, `list-bullet`, `list-numbered`, `list-task`, `quote`, `unlink`, `pending`, `skipped`, `hand-raised`, `microphone`, `microphone-muted`, `speaker`, `speaker-muted`, `hang-up`, `no-symbol`, `x-circle`, `thumbs-up`, `thumbs-down`, `reply`, `bell-slash`, `attach`, `terminal`, `globe`, `wrench`, `wrench-screwdriver`, `sparkles`, `clipboard`, `theme-system`, `theme-light`, `theme-dark`, `bars-3-bar`, `bars-3-center-middle`, `chat-bubble`, `chat-bubble-check`, `chat-bubble-plus`, `chat-bubble-x-mark`, `chat-bubble-left`, `chat-bubble-left-plus`, `layout-add-below`, `layout-halves`, `layout-single`, `layout-third-two-thirds`, `layout-thirds`, `layout-two-thirds-third`, `library`, `fit-height`, `page-landscape`, `page-portrait`, `superscript`, `subscript`, `special-character`, `footnote`, `cross-reference`, `abbreviation`, `page-break`, `table-of-contents`, `table-border-all`, `table-border-bottom`, `table-border-left`, `table-border-none`, `table-border-outside`, `table-border-right`, `table-border-top`, `merge-cells`, `unmerge-cells`, `file-image`, `file-audio`, `file-document`, `file-data`, `file-spreadsheet`, `file-markdown`, `file-schematic`, `file-circuit-board`, `file-symbol-library`, `file-footprint-library`, `file-gerber`, `file-3d-model`, `font-family`, `font-size`, `number-format`, `percent`, `currency`, `scientific-notation`, `fraction`, `unit`, `increase-decimals`, `decrease-decimals`, `cell-alignment`, `align-top-left`, `align-top-center`, `align-top-right`, `align-middle-left`, `align-middle-center`, `align-middle-right`, `align-bottom-left`, `align-bottom-center`, `align-bottom-right`, `wrap-text`, `cut`, `text-align-left`, `text-align-center`, `text-align-right`, `text-align-justify`, `book-open`, `map-pin`, `bug`, `settings`, `sign-out`, `git-branch`, `tag`, `cloud`, `font-color`, `background-color`, `increase-font-size`, `decrease-font-size`, `pan`, `zoom`, `orbit`, `zoom-fit`, `align-vertical-centers`, `cube-perspective`, `cutaway`, `sphere-faceted`, `sphere-wireframe`, `source`, `boundary`, `probe`, `results`, `thermal`, `electrical`, `electromagnetic`, `compaction`) from individually exported components such as `CloseGlyph`, drawn from Heroicons 24px outline paths that the library carries itself (beside each glyph, with the Heroicons MIT notice), so the package has no icon dependency. Two glyphs Heroicons lacks are drawn in the same outline style: `formula` as an italic f with a subscript x, and `resize` as one two-headed arrow from the top-left corner to the bottom-right. The glyphs for document formatting (`superscript`, `subscript`, `special-character`, `footnote`, `cross-reference`, `abbreviation`, `page-break`, `table-of-contents`), page and column layouts, table cells and borders, comment actions and file types are drawn for the library in the same outline style, after the Heroicons notice: `warning` as a sharp triangle, `save` as a disk, `drag-handle` as six grip dots and `fit-width` as a page with a two-headed arrow across it; the file-type glyphs `file-image`, `file-spreadsheet` and `file-markdown` as a rounded badge holding the type's emblem, in the glyph's single color, `file-markdown` an M beside a down arrow. `document`, `archive-box` and `film` are Heroicons' document, archive box and film; `file-document` is Heroicons' document with lines of text and `file-audio` its speaker with sound waves, both without the badge. `file-pdf`, `file-data`, `file-gerber` and `file-3d-model` are Heroicons' document holding the letters PDF, a code mark (a slash between two angle brackets), a stack of three plotted layers and an isometric cube. Four file glyphs are drawn in fixed colors that stay the same in every theme, from strokes that each carry their own color and fill (`src/core/file-glyph-strokes.ts`): `file-circuit-board` as a green board whose light green traces bend between gold pads and run off its edges, and `file-schematic` as a cream sheet holding a transistor, its wires and junction dots, with red pins at its edges. Their libraries are flat orange books turned slightly to the left, whose darker spine and back cover wrap under a white page block: `file-symbol-library` carries an amplifier symbol in dark ink with red pins on its cover, and `file-footprint-library` an isometric chip with gull-wing legs on pads. The table border glyphs (`table-border-*`) draw the cell grid as thin dotted strokes and the chosen edges solid, each stroke with its own width and dash pattern (`src/core/glyph-strokes.ts`). The tabular formatting glyphs are drawn for the library in the same outline style, with Heroicons marks where they fit: `number-format` as Heroicons' hashtag, `cut` as its scissors and `currency` as a banknote, so no one currency sign is implied; `unit` as a ruler laid diagonally, its ticks long and short in turn along its upper edge; `increase-decimals` and `decrease-decimals` as a decimal point with two or one zeros under an arrow pointing right or left, which keeps them apart from zoom and row or column insertion; the nine `align-<vertical>-<horizontal>` glyphs as a cell holding two ragged text lines at its top, middle or bottom and left, centre or right, and `cell-alignment`, the chooser, as the cell holding a three by three grid of dots. The `text-align-*` glyphs draw four lines, long and short in turn, set to the left, centre or right, or all long when justified. `book-open` is Heroicons' open book. The playback glyphs `backward`, `forward`, `play-circle` (a play mark in a circle) and `arrow-path-rounded-square` (a loop, for repeat) are Heroicons' marks of those names, and `wrench-screwdriver` its crossed wrench and screwdriver. `turn-counterclockwise` and `turn-clockwise`, arrows bending around most of a circle for a number field's turning steps (UIC-NUMBER-FIELD-3.7), are drawn for this library in the same style. `microphone`, `speaker`, `speaker-muted` and `hang-up` are Heroicons' microphone, speaker with waves, speaker with a cross and phone with a cross; `microphone-muted` strikes the microphone through from its top-left corner. `map-pin`, `bug`, `settings` and `sign-out` are Heroicons' map pin, ant bug, six-tooth cog and arrow leaving a rectangle; `tag` and `cloud` are Heroicons' tag and cloud, and `git-branch`, a branch leaving a line of commits, is drawn for this library in the same style. `chat-bubble-left` is Heroicons' left chat bubble; `chat-bubble-left-plus` draws a plus inside it. The text color glyphs leave a band at the bottom of the box for the swatch bar a [color button](COLOR-SWATCH.md#uic-color-swatch-3---color-button) draws there: `font-color` is a capital A and `background-color` a tipped paint bucket with a falling drop. `increase-font-size` and `decrease-font-size` pair a capital A with an arrow pointing up or down, which keeps them apart from `font-size`. The view navigation glyphs are drawn for 2D and 3D views: `pan` as a cross of four arrows pointing left, right, up and down; `zoom` as an outlined two-headed arrow that narrows toward its top, so up reads as away from the viewer and down as toward them; and `orbit` as a sphere inside a tilted orbit ring that crosses in front of it and ends in an arrowhead behind it, on a vertical axis drawn dashed above and below the sphere (`src/core/glyph-strokes.ts`). `zoom-fit` is Heroicons' magnifying glass holding the four corners of a square in its lens. `cube-perspective` is Heroicons' cube redrawn in strong three-point perspective, seen from above a corner, so its near edges are long and its far edges short. `cutaway` is a C-shaped block in isometric view, cut through both arms, whose two cut ends are hatched with thin diagonal lines as a section is in a drawing (`src/core/glyph-strokes.ts`). `sphere-faceted` is a low-polygon sphere, six facets around and four bands high, tilted toward the viewer and drawn in thin lines, its outline solid and its visible facet edges faded to a quarter; `sphere-wireframe` is the same sphere with its visible edges solid and its hidden rear edges drawn too, faded to about a third, each stroke carrying its own opacity. The simulation glyphs: `source` is a circle holding one wave of a sine, as an AC source is drawn in a circuit; `boundary` a domain standing on a wall hatched below it, as a fixed support is drawn; `probe` a test probe laid diagonally, its needle at the lower left, a guard and handle behind it and a cable leaving at the upper right; `results` a curve plotted on two axes; and the simulation types `thermal` a thermometer with a scale, `electrical` a resistor's zigzag between two leads and `electromagnetic` a horseshoe magnet in perspective, turned 45° and seen from above, its poles banded. `compaction`, the mark of a condensed conversation, draws three lines of text, the last one short, between two rounded arrows that turn around them, one rising at the left and one falling at the right. `align-vertical-centers` draws two arrows, from above and from below, pointing at a horizontal line between them. A lone dot (the point of the help glyph's question mark, the dot of the info, error and warning marks) is drawn as a small open circle that stays visible in a 10 or 12 pixel box at any pixel ratio, rather than Heroicons' 0.008 square, which renderers drop at small sizes. Imports retain only the defaults that consumers use. `Glyph` accepts an imported `icon` component; `useGlyph(name, fallback)` resolves an override or the supplied fallback without importing a default catalog. A glyph is decorative: it renders with `aria-hidden="true"`, and its host component supplies the accessible name. Every glyph carries the `ui-glyph` class and `data-glyph` with its name, so a host can size and color glyphs without knowing which component drew them; the full-color file glyphs keep their own colors.

Implementation: `src/core/glyphs.tsx`, `src/core/text-glyphs.tsx`, `src/core/table-glyphs.tsx`, `src/core/view-glyphs.tsx`, `src/core/file-glyphs.tsx`, `src/core/glyph-strokes.ts`, `src/core/file-glyph-strokes.ts`, `src/core/glyph-component.tsx`, `src/core/glyph-types.ts`, `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`, `src/core/glyphs.test.ts`, `e2e/icon.spec.ts`

### UIC-PROVIDER-2.2 - Replacing a glyph

`UiProvider`'s `glyphs` prop shall replace glyphs by name with any component that accepts `className`, `aria-hidden` and `focusable`. Replacing one glyph changes only that glyph.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`

## UIC-PROVIDER-3 - Text

### UIC-PROVIDER-3.1 - Language files

Every piece of text a component renders itself (button labels such as Close, live announcements, empty-state text, counted and listed text) shall come from a language file: a flat JSON object of ICU MessageFormat messages, one per text key, that defaults to English. Components read the compiled text of the string modules they use through `useText(...modules)`; `useStrings()` reads every module, for a host that renders the library's text itself. A message names its values (`{count}`, `{name}`), counts them with `plural`, picks words with `select`, and keeps apostrophes and angle brackets as written. A malformed message throws when it is formatted. The text keys are declared in one module per area under `src/core/strings/`, each with its English messages and the message values its text functions read (`defineStrings`); `UiStrings` gathers every module the directory's index lists, so a new module is one line there and the keys do not change with the grouping. Each module compiles on first read, for each provider language and locale, so importing the library does no string work, a page compiles only the text of the components it renders, and a bundle that imports one component carries only the English of the modules that component reads. The English language file stays the one source of English text: `npm run generate:locales` splits it into one English module per string module and fails on a key no module declares or a declared key the file lacks.

Implementation: `src/core/message-format.ts`, `src/core/strings.ts`, `src/core/strings/`, `src/core/locales/`, `src/core/provider.tsx`, `src/core/use-strings.ts`, `scripts/generate-locales.mjs`
Verification: `src/core/provider.test.tsx`, `src/core/message-format.test.ts`, `src/core/strings.test.ts`

### UIC-PROVIDER-3.2 - Replacing text

`UiProvider`'s `translation` prop shall take a language file with its language (`UiTranslation`, `{ language, messages }`, a shipped one or `defineTranslation(language, messages)` for a host's own). Its messages replace the parent's by key and its language becomes the active translation language (UIC-PROVIDER-3.4). The `messages` prop shall replace keys over that translation and use its language. A provider without `translation` inherits the parent's active language. A key omitted by both keeps the parent's message and that message's language. Built-in English fallbacks keep English plural rules and list words when a provider supplies a partial translation in another language.

Implementation: `src/core/provider.tsx`, `src/core/strings.ts`
Verification: `src/core/provider.test.tsx`

### UIC-PROVIDER-3.3 - Switching language on the fly

Changing a provider's `translation`, `messages` or `locale` shall rerender every component below it in the new language without remounting it, so a language menu can switch a running page. The provider compiles messages again only when its translation, messages or locale change: `translation` by its language and entries, `messages` and `glyphs` by their entries, so objects written inline that hold the same entries neither recompile the text nor re-render the components below. Giving or removing any option, `locale` and `navigate` included, also keeps every component below mounted with its state and focus, in nested providers too: the provider always renders the same wrappers, and a wrapper whose option is absent passes on the outer one.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`, `src/core/provider-options.test.tsx`, `e2e/languages.spec.ts`, `e2e/provider.spec.ts`

### UIC-PROVIDER-3.4 - Locale rules

Messages shall format with two locales. Each built-in message keeps the language of the translation or override that supplied it, with `en` for built-in English fallbacks (UIC-PROVIDER-3.2). That language picks plural categories (including languages without plural forms, such as Japanese) and the words and punctuation a list value joins with (`A, B, and C`, `A, B et C`, `A、B、C`), and names the unit of a count of days, weeks, months or years (`7 days`, `7 jours`). The provider's locale, which is the locale React Aria uses below it (UIC-PROVIDER-4.1), and `en-US` outside every provider, writes and groups the digits of every number argument: `#`, `{n, number}` and a number given to a plain `{count}`, so a sentence never mixes the reader's digits with Latin ones (`١٢٬٣٤٥ cards, limit ١٢٬٣٤٥`) and a count in a language without plural branches (`{count} 件`) is grouped as in English (`12,345 件`). So a host that ships English text only and formats in the reader's locale reads "21 more items" and "0 items" in a Russian or French browser, with the digits grouped the reader's way. A language file carries its language, so a provider given French messages never picks English plurals by omission. Line and column numbers and other identifiers pass as text, so they never group.

Implementation: `src/core/message-format.ts`, `src/core/provider.tsx`, `src/core/strings.ts`
Verification: `src/core/message-format.test.ts`, `src/core/provider.test.tsx`, `e2e/languages.spec.ts`

### UIC-PROVIDER-3.5 - Shipped languages

The package shall ship English (`en`), French (`fr`), Spanish (`es`) and Japanese (`ja`) language files from `@flamboyantengineer/ui-components/locales`, each a `UiTranslation` named by its language, and as JSON from `@flamboyantengineer/ui-components/locales/<language>.json` for hosts that load or edit them as data. Every shipped file has every English key, and each message uses only values its English message provides. The JSON files are the source translators edit. A text that says the same thing under several keys (`scripts/lib/shared-texts.mjs`) stands there once, so it is translated once; the shipped files hold it under each of its keys, and a host replaces each key on its own. `npm run generate:locales` writes each as a module the library imports, so the built package contains no JSON import attributes, and the build writes the complete JSON files beside the modules. A test fails while a module and its JSON file disagree, and `npm run check:package` rejects an import attribute in the built JavaScript.

Implementation: `src/core/locales/`, `scripts/generate-locales.mjs`, `scripts/copy-locales.mjs`, `scripts/lib/shared-texts.mjs`, `scripts/check-package.mjs`, `package.json`
Verification: `src/core/locales/index.test.ts`, `e2e/languages.spec.ts`

### UIC-PROVIDER-3.6 - Host messages

`formatMessage(message, values, locale)` and `useFormatMessage()` shall format a host's own ICU messages with the same rules, so a host builds its sentences, counts and lists the way the library does. `formatMessage` takes one locale for both the language and the numbers, or a `MessageLocales` (`{ language, locale }`) that gives each its own; the hook uses the language of the provider's active translation and its locale. A list value `{ items, type: 'or' }` or `{ items, type: 'unit' }` joins its items with "or" or with commas only. An argument passed as `undefined` or `null` reads as empty text, picks a `select`'s `other` branch and counts as zero in a plural (picking its `=0` branch) or a number, at any depth of the message. When a message uses one argument more than once, each occurrence applies its own rule. An argument the message names but `values` leaves out throws, as a malformed message does, so a misspelt argument or a stale translation never prints a silent gap. Only the own entries of `values` are arguments, so a name such as `toString`, `constructor` or `__proto__` is provided or left out like any other.

Implementation: `src/core/message-format.ts`, `src/core/provider.tsx`
Verification: `src/core/message-format.test.ts`, `src/core/provider.test.tsx`, `e2e/languages.spec.ts`

## UIC-PROVIDER-4 - Locale

### UIC-PROVIDER-4.1 - React Aria locale

`UiProvider`'s `locale` prop shall set the locale React Aria uses for formatting, collation and text direction below it. Without it, the provider takes the outer locale: a parent provider's, a host's `I18nProvider`'s, or else the browser's. That one locale serves both React Aria and the provider's text (UIC-PROVIDER-3.4) and `useFormatMessage`, so a provider given `translation` alone formats its sentences as its components format dates and numbers. `useLocale()` returns that locale, so a host formats its own dates and numbers in it, as the components do; outside every provider it returns React Aria's locale (a host `I18nProvider`'s or the browser's), which the components format dates and numbers in there. A `locale` written with underscores (`en_US`) is read with hyphens. An empty one counts as absent, and so does one that is no BCP 47 locale (`C`), which development builds name in one console warning, so a value from a cookie or the server's environment never fails the render.

Implementation: `src/core/provider.tsx`, `src/core/provider-settings.ts`
Verification: `src/core/provider.test.tsx`, `src/core/provider-options.test.tsx`, `e2e/languages.spec.ts`

## UIC-PROVIDER-5 - Links

### UIC-PROVIDER-5.1 - Link renderer

Components that draw links (breadcrumbs, list rows, tree items) shall render them through the provider's `renderLink`, a render prop that receives the anchor props including `href`, so a host can route them through its router. The default renders a plain anchor.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`, `e2e/provider.spec.ts`

### UIC-PROVIDER-5.2 - Client-side navigation for React Aria links

When the host passes `navigate` (and optionally `useHref`), React Aria links, menu items and tabs with an `href` shall navigate through it instead of a full page load. Each is merged field by field over the outer provider's: a nested provider without `navigate` uses the outer provider's, and one without `useHref` keeps the outer one's; with none, links load their page as native links do, and a link with a target, a download or a modifier key always opens natively.

Implementation: `src/core/provider.tsx`
Verification: `src/core/provider.test.tsx`, `src/core/provider-options.test.tsx`, `e2e/provider.spec.ts`

## UIC-PROVIDER-6 - Storage

### UIC-PROVIDER-6.1 - Storage adapter

Components that persist layout state (panel sizes, column widths, collapsed sections) shall read and write it only through the provider's `storage` adapter, under a key the caller supplies. Changing either the key or adapter reads that pair's stored value without remounting; state without a key survives an adapter change. Neither the server render nor hydration reads the adapter: both show the initial value, so they agree whatever each side's storage holds, and the render after hydration reads the stored value as an adapter change would, without writing the initial value over it; a render on the client alone reads the store from its first render. The setter is stable for one committed key and adapter pair. Changing either expires it, even on returning to the previous pair. A call after expiration or unmount does nothing, including skipping functional updaters. Updates use the latest committed state, so a suspended render cannot change the value or destination of a visible control's write, and consecutive functional updates compose. The default adapter keeps values in memory for the page session. The adapter is compared by identity, and `createSafeStorage` returns the same wrapper for the same storage, so a provider that wraps its storage while rendering keeps one adapter. Library source never accesses browser storage directly.

Implementation: `src/core/storage.ts`, `src/core/provider.tsx`, `src/utils/use-is-client.ts`, `eslint.config.js`
Verification: `src/core/provider.test.tsx`, `src/core/provider-storage.test.tsx`, `e2e/provider.spec.ts`, `test/lint-rules.test.ts`

### UIC-PROVIDER-6.2 - Unreadable values

A stored value that cannot be parsed, or that parses to data of the wrong shape, shall fall back to the component's initial value: `usePersistentState` requires a codec, `PersistentStateCodec<T>` (`{ parse(raw): T, stringify(value): string }`, whose `parse` throws on data of another shape), and the package exports from `./utils` the ones the library uses: `createJsonCodec(read, write?)`, `createListCodec(isEntry)`, `booleanCodec`, `numberCodec`, `keyCodec` and `keyListCodec`. Every component that persists state reads it through a codec that checks the shape it expects, and refuses a list as a whole when one of its entries is not valid, so old, stale or corrupted data never fails a render. `createSafeStorage` wraps a storage that may throw, so reads return nothing and writes are dropped instead of failing; `usePersistentState` does the same whatever adapter it is given, so an adapter over blocked or full browser storage, or a codec whose `stringify` throws, falls back to the initial value or drops the write without failing a render or an effect.

Implementation: `src/core/provider.tsx`, `src/core/storage.ts`, `src/utils/json-codec.ts`
Verification: `src/core/provider.test.tsx`, `src/core/provider-delayed-write.test.tsx`, `src/utils/json-codec.test.ts`, `e2e/provider.spec.ts`

### UIC-PROVIDER-6.3 - Delayed writes

`usePersistentState(key, initialValue, { codec, writeDelay })` shall return the value, its setter and `flush`. The value changes at once. With `writeDelay`, the adapter write waits that many milliseconds after the last change and writes only the last value, encoded only then, so a burst of changes such as typing writes once; `flush` writes a waiting change now. A waiting change shall be written under the key and adapter it was made for when the key or adapter changes, when the component unmounts and when the page hides (`pagehide`, or the document becoming hidden, which mobile browsers report before freezing or discarding a tab without `pagehide`). The value the state then shows shall agree with what that write left: a new adapter over the same backing store (an adapter wrapped anew on each render, such as an inline `createSafeStorage`) is read again once the waiting change is written, before paint, so the state keeps the newer value rather than rolling back, while a different store, or a new key, shows its own value. A component hidden and shown again (React `Activity`) keeps the state it had, also when the store refused its writes or holds nothing for the value it cleared, and reads again only when the stored text changed while it was hidden. Storage is never written during render. Without `writeDelay` every change is written at once. With `isEmpty`, a value it calls empty (a cleared draft) is removed from the adapter with `removeItem` instead of written, so keys for values nobody needs do not pile up; the next read finds nothing and starts from the initial value.

Implementation: `src/core/provider.tsx`, `src/core/use-stored-state.ts`, `src/core/delayed-write.ts`, `labs/src/provider-storage-cases.tsx`
Verification: `src/core/provider-delayed-write.test.tsx`, `src/core/provider-activity.test.tsx`, `e2e/provider.spec.ts`

### UIC-PROVIDER-6.4 - Controlled or persisted values

`usePersistedValue({ value, defaultValue, onChange, persistKey, codec })` shall be the one way a component persists a value its caller may also control. While `value` is defined it is the value, storage is neither read nor written, and setting the value only reports it through `onChange`. While `value` is undefined the component holds the value, starting from what is stored under `persistKey` through the codec, else from `defaultValue`, and setting it stores it and reports it. Without `persistKey` the held value is plain state. On release it starts from the last controlled prop the caller supplied. Declined changes are discarded. With a key, release follows the usual storage and default rules. Neither handover reports a change. Navigation Rail, Tabs, Dock Panel and Split View persist through it, and their codecs are built with `createJsonCodec`, whose optional `write` turns a value into the data stored.

Implementation: `src/utils/use-persisted-value.ts`, `src/utils/json-codec.ts`, `src/core/controllable-state.ts`
Verification: `src/utils/use-persisted-value.test.tsx`, `src/utils/json-codec.test.ts`

### UIC-PROVIDER-6.5 - A key the library chose

States that persist under a key the library itself gives every instance of a component (the reader's sending options of `Chat`, UIC-CHAT-3.14) shall hold one value: a change in one is shown and used by every other mounted state of the same adapter and key at once, also when the store refuses the write, and a state hidden meanwhile takes it when it shows again. Under a key the caller supplies, one component per key is the rule, and each state keeps its own copy.

Implementation: `src/core/shared-value.ts`, `src/core/use-stored-state.ts`
Verification: `src/core/shared-value.test.tsx`

## UIC-PROVIDER-7 - Overlay presence

### UIC-PROVIDER-7.1 - Interactive overlays

The library shall count each interactive overlay while it is open: a menu and each open submenu, the popups of select, combobox, completion, date and time (calendar and its month and year lists), relative date, color and emoji fields, and every popover, including an anchored modal. The count starts when the overlay opens and ends when it closes, before any exit animation. Tooltips, hover cards, a code editor's hover hint, a rich text editor's selection toolbar and toasts never count. `useOverlayPresence()` shall return an `OverlayPresence` for synchronous reads (`isActive()`, `getCount()`) and `subscribe(listener)`, and `useIsOverlayActive()` shall return whether one is open and re-render when that changes. Every library overlay counts through one presence mark rendered just before its popover, which follows the open state the popover follows, so nothing scans the page.

Implementation: `src/core/overlay-presence.tsx`, `src/components/popover/popover-presence.tsx`
Verification: `src/core/overlay-presence.test.tsx`, `e2e/provider.spec.ts`

### UIC-PROVIDER-7.2 - Exact registrations

An overlay shall be counted once however it opens (a trigger, `isOpen`, a submenu) and released exactly once however it closes: Escape, an action, an outside press, a controlled `isOpen` turning false, or unmount, including in Strict Mode. React Aria's hidden copy of a collection's content counts with the overlay it copies. Listeners are called after the count changes, once for changes made together, so overlays that replace one another in one update report no gap; nested overlays keep the presence active until the last one closes.

Implementation: `src/core/overlay-presence.tsx`, `src/components/popover/popover-presence.tsx`
Verification: `src/core/overlay-presence.test.tsx`

### UIC-PROVIDER-7.3 - Scope

The outermost `UiProvider` shall hold one overlay presence for every component below it, its portals and nested providers included; separate provider trees, such as separate React roots or documents, keep separate counts. Components outside any provider share one page-wide presence. A presence ends with its provider; overlays that unmount with it release their counts.

Implementation: `src/core/overlay-presence.tsx`, `src/core/provider.tsx`
Verification: `src/core/overlay-presence.test.tsx`

## UIC-PROVIDER-8 - Clock

### UIC-PROVIDER-8.1 - One clock and time zone

`UiProvider`'s `getNow` and `timeZone` props shall be the clock and the IANA time zone that every component reading now or today uses when it is not given its own: `RelativeTime`, `Attribution`, `RelativeDateField`, `CalendarView`, `Timeline` and `LineChart`. A nested provider without them uses its parent's. Without a provider the clock is the current time and the zone the browser's. `useNow(getNow?)`, `useToday(timeZone?, getNow?)` and `useTimeZone(timeZone?)` read the same sources for host components. A component that reads `useToday` renders again at midnight in its zone, so a calendar or timeline left open overnight marks the new day. An empty `timeZone`, the provider's or a component's own, counts as absent, and so does one that does not exist, which development builds name in one console warning: a component given one reads days in the provider's zone.

Implementation: `src/core/clock.ts`, `src/core/provider.tsx`, `src/core/provider-settings.ts`
Verification: `src/core/clock.test.tsx`, `src/core/clock-midnight.test.tsx`, `src/core/provider-options.test.tsx`

### UIC-PROVIDER-8.2 - Hydration-stable reads

A server render and the hydration of its markup shall never read the clock or the device's time zone, so their output matches wherever and whenever each runs: `useNow` and `useToday` return `null` and `useTimeZone` returns the given or provided zone, else UTC. The first client render after hydration reads them, and a render on the client alone reads them from the start. Components show what does not depend on now until then: absolute dates instead of relative words, date headings instead of `Today`, no today marker, and an empty, busy calendar or timeline when nothing else places it.

Implementation: `src/core/clock.ts`
Verification: `src/core/clock.test.tsx`, `src/core/clock-hydration.test.tsx`

## UIC-PROVIDER-9 - Math

### UIC-PROVIDER-9.1 - Math renderer

`UiProvider`'s `renderMath` shall supply a `MathRenderer` (LaTeX to MathML, [UIC-MATH-PREVIEW-1.4](MATH-PREVIEW.md#uic-math-preview-14---safe-rendering)) to the components below it that show math without a renderer of their own: Markdown comments ([UIC-COMMENT-THREAD-3.7](COMMENT-THREAD.md#uic-comment-thread-37---math)), chat messages ([UIC-CHAT-26.6](CHAT.md)), `MathPreview` and `MathField`. A component's own renderer wins over it, and a nested provider without `renderMath` inherits the outer one. `useMathRenderer()` returns it, or `undefined` outside every provider that sets one. The types live in the core entry, so setting a renderer imports neither KaTeX nor the math components. It is compared by identity: another renderer typesets the math on screen again, in comments, messages, previews and fields, and the math shown stays until it answers. A component's own renderer may be a new function each render, so another one of those is asked only for the next source.

Implementation: `src/core/math-renderer.ts`, `src/core/provider.tsx`, `src/components/math-preview/math-render.ts`, `src/utils/math-text.tsx`, `src/components/math-preview/math-preview.tsx`, `src/components/math-preview/math-field.tsx`
Verification: `src/core/provider-math.test.tsx`

## Hooks

| Hook         | Kind      | Values | Description                                                                                       |
| ------------ | --------- | ------ | ------------------------------------------------------------------------------------------------- |
| `ui-glyph`   | root      |        | Every built-in glyph's `<svg>`, alongside the slot class of the component that draws it.          |
| `data-glyph` | attribute |        | The glyph name (`close`, `chevron-down`, …), also passed to replacement glyphs from the provider. |
