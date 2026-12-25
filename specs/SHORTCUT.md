# Shortcut

`Shortcut` shows a keyboard chord, or a sequence of chords, in the notation of the reader's platform: symbols without separators on macOS (`⇧⌘K`), key names joined by `+` elsewhere (`Ctrl+Shift+K`). Callers write one canonical chord; the formatting functions give the same text for tooltips and descriptions. `KeyHints` composes shortcuts into a key legend on one metadata line ([META-LINE.md](META-LINE.md)). A shortcut only reports a binding; it never registers or activates one.

## UIC-SHORTCUT-1 - Formatting

### UIC-SHORTCUT-1.1 - Canonical chords

A chord shall be either text such as `Ctrl+Shift+K` or an object `{ key, modifiers }`. In text, the modifier prefixes, in any letter case, are each followed by `+` or `-`, with optional spaces around it, and the rest is the key: `Ctrl` (also `Mod`), `Control`, `Alt` (also `Option` or `Opt`), `Shift` and `Meta` (also `Cmd`, `Command`, `Win` or `Super`), so `ctrl+k`, `CTRL+K`, `Ctrl-K`, `Mod+K`, `Option+K`, `Command+K` and `Win+K` are chords. The key is a single character, upper-cased when it is a letter, or a keyboard event `key` name in any letter case (`Escape`, `Enter`, `ArrowUp`, `F5` …), or a common other name of one (`Esc`, `Up`, `Down`, `Left`, `Right`, `Del`, `Ins`, `Return`, `Space`, `PgUp`, `PgDn`, `Plus`). Any other key name is kept as written, so it never matches a key press, and a development build warns about it once. `Ctrl` (modifier `primary`) shall mean Command on macOS and Control on Windows and Linux; `Control` (modifier `control`) shall always mean the physical Control key; `Cmd` and `Meta` mean the Meta (Command) key.

Implementation: `src/components/shortcut/shortcut-format.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`

### UIC-SHORTCUT-1.2 - Platform notation

`formatShortcut(chord, platform)` shall draw modifiers in the order Control, Alt (Option), Shift, Meta (Command), each once however often or in whatever order the chord names them. On `mac` they are `⌃⌥⇧⌘` with no separator; on `windows` and `linux` they are `Ctrl`, `Alt`, `Shift` and `Meta`, joined to the key by `+`. Punctuation keys (including `+`) and arrow symbols are drawn as written; a named key is drawn as the key it names, so `Esc` draws `Escape` and `PgUp` draws `PageUp`, and a space, written `Space`, `Spacebar` or as the key `' '`, draws `Space`, never an empty keycap. A chord with an empty key formats as empty text. `formatShortcutKeys` returns the same keycaps as a list.

Implementation: `src/components/shortcut/shortcut-format.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-1.3 - Readable text

`formatShortcutAccessibleText(chord, { platform, keyName })` shall return the chord as words separated by spaces, modifiers in the same order: `Control`, `Option`, `Shift`, `Command` on `mac` and `Control`, `Alt`, `Shift`, `Meta` elsewhere, then the key. Symbol keys are named (`↑` Up Arrow, `↓` Down Arrow, `←` Left Arrow, `→` Right Arrow, `.` Period, `,` Comma, `\` Backslash, `+` Plus, space Space); other keys read as written. The names come from the provider string `shortcutKeyName` ([PROVIDER.md](PROVIDER.md)), which a host replaces to translate them; the `keyName` option replaces them for one call.

Implementation: `src/components/shortcut/shortcut-format.ts`, `src/core/strings.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`, `src/components/shortcut/shortcut.test.tsx`

### UIC-SHORTCUT-1.4 - Platform detection

`detectShortcutPlatform(source)` shall read the browser's client-hint platform, then its legacy platform, then its user agent, and report `mac` for Mac, iPhone, iPad and iPod values, `windows` for Windows values and `linux` otherwise, including when there is no browser. The source defaults to the browser's `navigator` and can be passed explicitly, so detection is testable. `getShortcutPlatform()` shall detect once on first use and reuse the result; every function that formats without an explicit platform uses it, and passing a platform skips detection entirely.

Implementation: `src/components/shortcut/shortcut-format.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`

### UIC-SHORTCUT-1.5 - Tooltip and description text

`formatShortcutTooltip(label, chord)` shall return `Label (chord)` in platform notation, the chord alone without a label and the label alone without a chord. `formatShortcutDescription(description, chord, { platform, keyName })` shall return the description followed by `. ` and the chord's readable words, keeping an existing description, and nothing when both are empty.

Implementation: `src/components/shortcut/shortcut-format.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`

### UIC-SHORTCUT-1.6 - Key shortcuts attribute

`formatAriaKeyShortcuts(chord, platform)` shall return the chord as an `aria-keyshortcuts` value for the platform: the modifiers in the same order as `Control`, `Alt`, `Shift` and `Meta` (so `Ctrl` is `Meta` on `mac`), then the key, joined by `+`. A single-character key is upper-cased; `+` is `Plus`, a space is `Space`, the arrow symbols are `ArrowUp`, `ArrowDown`, `ArrowLeft` and `ArrowRight`, and named keys such as `Enter` or `F2` stay as written. A chord with an empty key yields empty text. [Button](BUTTON.md) publishes it for its `shortcut`.

Implementation: `src/components/shortcut/shortcut-format.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`

### UIC-SHORTCUT-1.7 - Key sequences

A sequence shall be an array of chords pressed one after another, such as `['G', 'I']` or `['Ctrl+K', 'Ctrl+C']`. `formatShortcut` shall draw each chord in platform notation and join them with a space (`G I`, `⌘K ⌘C`), and `formatShortcutAccessibleText` shall join the chords' readable words with the provider string `shortcutThen` (`G, then I`), which the `joinSteps` option replaces for one call. Chords with an empty key are skipped, a sequence of one chord reads as that chord, and `formatShortcutTooltip` and `formatShortcutDescription` take sequences too. `formatAriaKeyShortcuts` takes single chords only, because `aria-keyshortcuts` cannot express a sequence.

Implementation: `src/components/shortcut/shortcut-format.ts`, `src/core/strings/common.ts`
Verification: `src/components/shortcut/shortcut-format.test.ts`

### UIC-SHORTCUT-1.8 - Matching key presses

`matchesChord(event, chord)` shall tell whether a key press is exactly the chord on the platform, with exactly its modifiers held (`Ctrl` is Command on macOS, `Control` always the Control key), so a component acts on the chord it shows and names in `aria-keyshortcuts`. A Latin letter or digit matches the letter or digit the key types, so a letter a layout moved (`q` on the A key) is only that letter. Any other character matches as typed, upper-cased, and also as the letter or digit key in its place on a US layout (its `code`): `я` on a Cyrillic layout matches both `Control+Я` and `Control+Z`, `!` for Shift+1 both `Ctrl+Shift+!` and `Ctrl+Shift+1`, `π` for Option+P both `Alt+π` and `Alt+P`. A symbol chord names every modifier held, so Shift+/ is `Ctrl+Shift+?`. A press with AltGr held that types a character other than a Latin letter or digit is text entry, as when AltGr+Q types `@`, and never matches, even though Windows also reports it as Control+Alt. `isChordPress` adds that a repeated key and a key of a text composition never match. `readCommandKey(event)` gives the key a Control or Command press names to handlers that read one letter: the key typed, lower-cased, or for a character other than a Latin letter or digit the letter or digit key in its place (`я` on the Z key reads `z`). A keydown without a key, as a browser sends when it autofills a field, matches no chord and reads as an empty key.

Implementation: `src/components/shortcut/shortcut-match.ts`
Verification: `src/components/shortcut/shortcut-match.test.ts`, `e2e/shortcut.spec.ts`

## UIC-SHORTCUT-2 - Shortcut

### UIC-SHORTCUT-2.1 - Keycaps

`Shortcut` shall render a `<kbd>` root (React Aria `Keyboard`) holding the `ui-shortcut__keys` wrapper, which draws one `<kbd>` keycap per modifier and key in the `ui-shortcut__key` slot, with the platform separator between them, so its text equals `formatShortcut`. It publishes the notation drawn in `data-platform` and uses the detected platform unless `platform` is set. On the server and while hydrating it draws the notation detection reports without a browser (`linux`), so the hydrated markup matches, then draws the browser's own notation. A chord with an empty key renders nothing.

Implementation: `src/components/shortcut/shortcut.tsx`, `labs/reference/shortcut.css`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-2.2 - Accessibility

The keycaps shall be hidden from assistive technology, and the chord's readable text shall be present in the visually hidden `ui-shortcut__text` slot, so a screen reader reads `Shift Command K` rather than symbols. With `decorative` the readable text is left out, for a control that already describes the chord. Inside a React Aria menu item the shortcut is the item's keyboard slot, so the item names it in its accessible description.

Implementation: `src/components/shortcut/shortcut.tsx`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-2.3 - Hooks and caller attributes

`Shortcut` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to its `<kbd>` root.

Implementation: `src/components/shortcut/shortcut.tsx`
Verification: `src/components/shortcut/shortcut.test.tsx`

### UIC-SHORTCUT-2.4 - Sequences

`Shortcut` given a sequence of two or more chords shall draw each chord's keycaps in a `ui-shortcut__chord` slot inside `ui-shortcut__keys`, the chords separated by a space, so its text equals `formatShortcut`; its readable text is the sequence's ([UIC-SHORTCUT-1.7](#uic-shortcut-17---key-sequences)). A single chord draws its keycaps directly in `ui-shortcut__keys`. `KeyHints` accepts sequences among a hint's keys.

Implementation: `src/components/shortcut/shortcut.tsx`, `labs/reference/shortcut.css`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-2.5 - Text appearance

`Shortcut` shall publish its `appearance` in `data-appearance`: `text` (the default) asks the stylesheet to draw the keys as quiet inline text, such as `Ctrl+Shift+K` or `⌘⇧K`, with no key backgrounds, borders or minimum widths, in a muted color, and `keycaps` to box each key. Both draw the same markup, notation, separators and readable text, so only the stylesheet tells them apart and a sequence's chords stay separated. A shortcut without `appearance` takes the nearest `ShortcutAppearanceContext` value, `text` by default, so a host can set the appearance of the shortcuts the library composes, such as those of menu items and button tooltips, for a whole subtree. `KeyHints` passes its own `appearance` to each of its shortcuts.

Implementation: `src/components/shortcut/shortcut.tsx`, `labs/reference/shortcut.css`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/shortcut.spec.ts`

## UIC-SHORTCUT-3 - Key hints

### UIC-SHORTCUT-3.1 - Legend

`KeyHints` shall render its `hints`, each `{ keys, action }`, as one `MetaLine` whose root also carries `ui-key-hints`: each hint in a `ui-key-hints__hint` slot holding its keys as `Shortcut`s (in the given `platform`), a space, and its action in the `ui-key-hints__action` slot. Hints are separated by the metadata line's separator, so `↑`, `↓` move and `Enter` select read `↑↓ move · Enter select`.

Implementation: `src/components/shortcut/shortcut.tsx`, `src/components/meta-line/meta-line.tsx`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-3.2 - Hooks and caller attributes

`KeyHints` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/shortcut/shortcut.tsx`
Verification: `src/components/shortcut/shortcut.test.tsx`

### UIC-SHORTCUT-3.3 - Named legend

`aria-label` or `aria-labelledby` shall name the legend as a group ([UIC-META-LINE-1.6](META-LINE.md#uic-meta-line-16---naming)), so a legend beside a composer can be announced as, for example, "Composer keys".

Implementation: `src/components/shortcut/shortcut.tsx`, `src/components/meta-line/meta-line.tsx`
Verification: `src/components/shortcut/shortcut.test.tsx`, `e2e/chat.spec.ts`

## UIC-SHORTCUT-4 - Shortcut scopes

### UIC-SHORTCUT-4.1 - Scopes and precedence

`useShortcut(shortcut, onPress, options)` shall call `onPress` with the key event when its chord is pressed where it answers, and prevent the browser's own use of the press. Inside a `ShortcutScope`, it answers only while the press comes from within the scope's `ui-shortcut-scope` element; outside any scope, or with `isGlobal`, anywhere in its document. One press answers one shortcut: the one of the innermost scope holding the press, then the scopes around it, then the document-wide ones, and among those of one place the one registered last. `isDisabled` on a scope silences the shortcuts inside it and inside its nested scopes (`data-disabled` on the scope), and `isDisabled` on a shortcut silences that one, in both cases letting the next one answer. `isGlobal` removes the focus restriction only. A disabled scope silences global shortcuts registered inside it, including within a nested scope. Scopes go by the document tree: content portalled out of a scope is outside it unless it holds a scope of its own. `null` registers nothing.

Implementation: `src/components/shortcut/shortcut-scope.tsx`, `src/components/shortcut/shortcut-registry.ts`
Verification: `src/components/shortcut/shortcut-scope.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-4.2 - Modals and handled presses

A press from inside a modal overlay (a blocking or anchored `Dialog`, a `Drawer`, the `CommandPalette`, a modal `Tour` that is not leaving, a menu, the list of an open select, a modal `Popover` or field popup, or any `aria-modal` element; a non-modal `Dialog`, `Popover` or `Tour` does not hold the page) shall answer only the shortcuts of scopes within that overlay; document-wide shortcuts and scopes outside it stay silent. A press whose default something already prevented answers no shortcut.

Implementation: `src/components/shortcut/shortcut-registry.ts`, `src/utils/page-holder.ts`, `src/components/popover/popover.tsx`
Verification: `src/components/shortcut/shortcut-scope.test.tsx`

### UIC-SHORTCUT-4.3 - Sequences

A sequence (`['G', 'I']`) shall run once its chords are pressed in turn, each within `sequenceTimeout` milliseconds (1000 by default, `Infinity` for no limit) of the one before; each chord of it is claimed (its default prevented). A press of another key cancels it and is then read as a fresh press; pressing a modifier alone neither starts nor cancels one, nor does the repeat of a key held down (its default is prevented), and the timeout passing cancels it. When a press matches the first chord of several shortcuts, the first of them in precedence decides: a single chord runs at once, while a sequence waits for its next chord with the other sequences that matched. Each of those sequences keeps its own timeout. Expiring or unregistering one leaves the others waiting.

Implementation: `src/components/shortcut/shortcut-registry.ts`
Verification: `src/components/shortcut/shortcut-scope.test.tsx`, `e2e/shortcut.spec.ts`

### UIC-SHORTCUT-4.4 - Exclusions

Chords shall match as [UIC-SHORTCUT-1.8](#uic-shortcut-18---matching-key-presses) says, so AltGr typing a character never matches, and no shortcut answers a key of a text composition (including key code 229). No shortcut answers a letter of a word the reader types to find an item of a list, tree, table or menu: once a letter found an item, each letter that follows it there within a second belongs to the word, whether or not it finds one; another key, or a second without a letter, ends it. A space continues a word but starts none, so a letter right after Space selected a row answers. A letter that starts no word answers. Unless allowed, a shortcut does not answer a press from a field that takes text or from editable content (`allowsEditable`); a checkbox, radio, file, color or button input takes no text, so a press there answers, a repeated key (`allowsRepeat`), or a chord the browser keeps (`allowsReserved`): `Ctrl+L`, `Ctrl+N`, `Ctrl+Q`, `Ctrl+R`, `Ctrl+T`, `Ctrl+W`, `Ctrl+Shift+N`, `Ctrl+Shift+T`, `Ctrl+Shift+W`, `Ctrl+Tab`, `Ctrl+Shift+Tab`, `F5`, `F11` and `F12`. The repeat of a single chord that answers without `allowsRepeat` is still claimed (its default prevented) and runs nothing, so a chord held too long never reaches the browser's own command for it; where the shortcut does not answer, as in a field, the repeat is left alone too.

Implementation: `src/components/shortcut/shortcut-registry.ts`, `src/components/shortcut/typed-word.ts`
Verification: `src/components/shortcut/shortcut-scope.test.tsx`

### UIC-SHORTCUT-4.5 - Registration

A shortcut shall be registered while its caller is mounted and its chord is unchanged, always call the latest `onPress` and options, and live in its own document: its scope's, or for a document-wide shortcut the document of the provider's portal container, so a press in another document never answers it. `useShortcut` returns `ariaKeyShortcuts`, the [UIC-SHORTCUT-1.6](#uic-shortcut-16---key-shortcuts-attribute) value for a single chord and `undefined` for a sequence, for the control it runs. The value is in the server's notation (Linux) while hydrating, as [`Shortcut`](#uic-shortcut-21---keycaps) draws its keys, and in the detected platform's once hydrated, so hydration matches the server; registration and matching always use the detected platform. [Command Palette](COMMAND-PALETTE.md#uic-command-palette-13---document-shortcut) registers its chord as a document-wide shortcut.

Implementation: `src/components/shortcut/shortcut-scope.tsx`
Verification: `src/components/shortcut/shortcut-scope.test.tsx`

## Hooks

| Hook                   | Kind      | Values                    | Description                                                   |
| ---------------------- | --------- | ------------------------- | ------------------------------------------------------------- |
| `ui-shortcut`          | root      | `kbd-group`               | The chord's `<kbd>` (React Aria `Keyboard`).                  |
| `ui-shortcut__keys`    | slot      |                           | The keycaps and separators, hidden from assistive technology. |
| `ui-shortcut__chord`   | slot      |                           | One chord's keycaps in a sequence.                            |
| `ui-shortcut__key`     | slot      | `kbd`                     | One keycap `<kbd>`.                                           |
| `ui-shortcut__text`    | slot      |                           | The readable text, visually hidden. Absent when `decorative`. |
| `data-platform`        | attribute | `mac`, `windows`, `linux` | The notation drawn.                                           |
| `data-appearance`      | attribute | `keycaps`, `text`         | Whether the keys draw as keycaps or as quiet text.            |
| `ui-key-hints`         | root      |                           | The legend's `<span>`, also `ui-meta-line`.                   |
| `ui-key-hints__hint`   | slot      |                           | One hint: its shortcuts, then its action.                     |
| `ui-key-hints__action` | slot      |                           | The hint's action text.                                       |
| `ui-shortcut-scope`    | root      |                           | The `ShortcutScope` region holding its shortcuts.             |
| `data-disabled`        | attribute | `true`                    | On the scope while its shortcuts are silenced.                |
