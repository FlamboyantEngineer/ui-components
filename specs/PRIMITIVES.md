# Primitives

The library's accessible behaviour comes from React Aria Components and its companion packages (`react-aria`, `@internationalized/date`). Those packages load in one place, `src/primitives/`, so the rest of the library depends on the building blocks it needs rather than on a vendor, and replacing the underlying library changes one directory.

## UIC-PRIMITIVES-1 - One boundary

### UIC-PRIMITIVES-1.1 - Imports go through the primitives

Library source, its unit tests and the test helpers shall import React Aria building blocks only from `src/primitives/` (`src/primitives/index.js`); the labs use none of them (UIC-PRIMITIVES-1.4). Only modules inside `src/primitives/` shall import `react-aria-components`, `react-aria`, `react-stately`, the scoped `@react-aria/*`, `@react-stately/*` and `@react-types/*` packages, or `@internationalized/*`. Lint rejects any other import of them.

Implementation: `eslint.config.js`, `src/primitives/index.ts`
Verification: `test/primitives.test.ts`

### UIC-PRIMITIVES-1.2 - An explicit inventory by area

`src/primitives/` shall re-export by name exactly the building blocks the library uses, grouped in one module per area (`core`, `flags`, `i18n`, `focus`, `actions`, `content`, `navigation`, `overlays`, `menus`, `collections`, `drag-and-drop`, `fields`, `dates`, `colors`), with `index.ts` re-exporting every area by name rather than with `export *`, since the areas are client modules (UIC-SERVER-COMPONENTS-1.1). A building block is added to its area when a component first needs it and removed when nothing uses it, so the inventory is the list of what a replacement must provide. Each area imports React Aria in one form, from the package entry (`react-aria`, `react-aria-components`), never from a module path such as `react-aria/useHover`; the one exception is a building block the entry does not export, imported from `react-aria/private/` or, for React Aria's shadow DOM switch, `react-stately/private/flags/flags`. Since private paths and contexts are only stable within one release, `package.json` pins `react-aria-components` exactly and `react-aria` and `react-stately` to the exact versions that release depends on, so a consumer installs one copy of each; Dependabot raises them together, and `npm run check:package` fails when a version is a range or differs from what the installed `react-aria-components` pins. The values the building blocks edit live in server-safe sibling modules, so server-safe utilities use them on the server: `date-values.ts` re-exports the date functions and reads the library's plain values (ISO 8601 date and time texts) as the building blocks' date objects and writes them back, so components convert values without exposing those objects, `color-values.ts` re-exports color parsing, and `flags.ts` re-exports React Aria's shadow DOM switch. The date-only parser accepts real four-digit Gregorian days in years 0001 through 9999. It returns `null` for an unreadable date or a year outside that range.

Implementation: `src/primitives/index.ts`, `src/primitives/date-values.ts`, `src/primitives/color-values.ts`, `package.json`, `scripts/check-package.mjs`
Verification: `test/primitives.test.ts`

### UIC-PRIMITIVES-1.3 - Names stay stable across a replacement

A primitive keeps its name and props when the library behind it changes: a replacement provides a module with the same exports, adapting the new library's props, states and data attributes to the ones the specs document. Component code, public props types and hooks do not change when a primitive's implementation does.

Implementation: `src/primitives/index.ts`
Verification: `test/primitives.test.ts`

### UIC-PRIMITIVES-1.4 - Labs use the public API

The labs show hosts how to use the library, so they shall import only its public API, from the component and core modules that `src/index.ts` exports, and never `src/primitives/`. Lint rejects a lab import of any module under `src/primitives/`, as it rejects a lab import of React Aria and its companion packages. A lab imports a component through its entry point (`src/components/<name>/index.js`) or its main module (`<name>.js`), never through one of its helper modules, so every symbol a lab uses is one a host can import. A lab imports from a `src/utils` or `src/core` module only the names that folder's index (`src/utils/index.ts`, `src/core/index.ts`) re-exports from it, and an index module itself; helpers only the labs need, such as `requireDefined`, live beside the labs. Lint (`ui/component-imports`) rejects the rest.

Implementation: `eslint.config.js`, `eslint-rules/index.js`
Verification: `test/primitives.test.ts`, `test/lint-rules.test.ts`

## UIC-PRIMITIVES-2 - A library-owned public API

### UIC-PRIMITIVES-2.1 - Public declarations expose no building block

No public type declaration shall import from `src/primitives/` or from React Aria and its companion packages: component props, values, events, render states and helpers are declared by the library. `npm run check:public-types` scans the built declarations (every `.d.ts` under `dist/` except `dist/primitives/`) and fails on any such import, so a caller can never depend on the implementation behind a component. `npm run check` runs it after the build, and hosted CI runs `npm run check` itself, so both use one gate list. CI passes `--skip test` and runs the unit tests in parallel shards on their own runners instead, without building the package: the tests that read it are a gate of their own, `test:package`; the required `check` status passes only when the gates and every shard passed. `--skip` refuses a name that is not a check. A failed check shall report its exit code or termination signal and its complete captured output before the runner exits unsuccessfully; a failed stage starts no later stage and prints no success summary.

Implementation: `scripts/check-public-types.mjs`, `scripts/check.mjs`, `.github/workflows/ci.yml`, `package.json`
Verification: `test/public-types.test.ts`, `test/package.test.ts`, `test/check.test.ts`

### UIC-PRIMITIVES-2.2 - A shared vocabulary the primitives satisfy

The library shall declare the vocabulary its components share in `src/core/`: collection keys and selections (`Key`, `Selection`, `SelectionMode`), overlay `Placement`, sorting (`SortDescriptor`, `SortDirection`), interaction events (`PressEvent`, `HoverEvent`, `PointerType`) and the prop groups built from them (`PressEventProps`, `HoverEventProps`, `FocusEventProps`, `KeyboardEventProps`, `AriaLabellingProps`, `OpenStateProps`, `SelectionProps`, `CollectionSelectionProps`, `ExpansionProps`, `OverlayPositionProps`, `OverlayDismissProps`), plus `ElementRender` for swapping elements. Each is shaped so that today's building blocks accept and produce it unchanged, which the tests check at compile time; a replacement adapts to the same shapes.

Implementation: `src/core/props.ts`, `src/core/events.ts`, `src/utils/render-element.ts`
Verification: `test/public-types.test.ts`

### UIC-PRIMITIVES-2.3 - Every type a public prop uses is exported

Every library type that an exported type names for a member, a parameter or a return type (an option union, a handler, a render state, a page of results) shall itself be exported from an entry point, so a host can name the type of any value it passes or receives. `npm run check:public-types` loads the built entry points (the root, `core`, `testing` and every component `index.d.ts`) and fails on each exported type that names an unexported library type there, including through the members it inherits from an unexported base. A type that only shapes another, such as an unexported base interface or the generic an exported alias instantiates (`ComboboxLoader = RemoteLoader<ComboboxItem>`), need not be exported itself.

Implementation: `scripts/check-public-types.mjs`, `tooling/lib/unexported-types.mjs`
Verification: `test/public-types.test.ts`

### UIC-PRIMITIVES-2.4 - Entry points by rule

The package shall export these entry points and no others: the root (every component except those whose optional peers it would require, `chat`, `math-preview` and `rich-text-editor`), `./core` (the provider and its hooks, glyphs, strings and the shared types), `./utils` (the library's utilities and shared hooks, the one home of each), `./testing`, `./labs`, `./locales`, one `./<folder>` per component folder (its `index.ts`, nested folders such as `./rich-text-editor/kit` and the opt-in `./field/menus` and `./comment-thread/formatted` included), and the stylesheets. A secondary entry `./<folder>/<part>` exists only where it loads materially less than its folder's index: at most half its code, measured bundled with the packages external, or fewer optional peers (the `./chat/*` parts). The secondary entries are `./button/group`, `./chart/sparkline`, `./text-diff/inline`, `./scroll-region/overview`, `./select-field/composed` and the `./chat/*` parts. A name is exported from one entry, and from the root once: the root re-exports top-level folder indexes, omitting opt-in nested indexes, and never a secondary entry other than the `./chat/*` parts that need no optional peer, and `./core` re-exports no utility. `npm run check:package` derives what the packed tarball must hold from the `exports` map: every target of an explicit entry, the targets of `./*` for every component folder the tarball ships (nested folders included), and at least one file for every other pattern; it then imports each explicit entry that resolves to JavaScript under Node’s export conditions, including direct string targets.

Implementation: `package.json`, `src/index.ts`, `src/core/index.ts`, `src/utils/index.ts`, `tooling/package-entries.mjs`, `scripts/check-package.mjs`, `scripts/lib/package-exports.mjs`
Verification: `test/package.test.ts`, `test/package-exports.test.ts`, `test/packed-package.test.ts`

## UIC-PRIMITIVES-3 - Adapted behaviour

### UIC-PRIMITIVES-3.1 - Paging keys keep the page still in a collection

Home, End, Page Up and Page Down (alone, with Shift, or with Control or Meta) pressed on an item of a selectable collection (`GridList`, `ListBox`, `Menu`, `TagList`, `Table` and `Tree`, and so every component built on them: Tree, Table, ListView, Board, CardGrid, TagGroup, ChatList, ColorSwatchPicker, SearchPane results, SelectField chips, Menu) shall move focus within the collection and shall not also scroll the page: the browser default is prevented once every handler has run, unless a handler took the key or stopped it, the key came from a text control inside an item (where it moves the caret; the control is read from the event's composed path, so a collection inside a shadow root keeps it too), or Alt is held. The collection then scrolls the item it focused into view, and once it has drawn it, an item still outside the window is scrolled into the window by the least scrolling (the summary row at the foot of a table taller than the window), so the item stays on screen whether the collection scrolls by itself or sits in the page's own scroll. React Aria 3.53 leaves the default on for these keys unless the move also selects; the primitives adapt it by wrapping each collection, and drop the wrapper once a pinned React Aria handles the keys itself (3.54 does).

Implementation: `src/primitives/collections.ts`
Verification: `test/collection-page-keys.test.tsx`, `e2e/collection-keys.spec.ts`

### UIC-PRIMITIVES-3.2 - A removed screen is freed

A page that loads the library's buttons or links shall not hold on to an element that left the page while its CSS transitions were running, nor to the screen it left with: about a second after a transition starts, the elements that are no longer in the page are taken off React Aria's page-wide list of running transitions. React Aria 3.53 forgets a removed element only when a single property was changing, since it listens for one `transitioncancel` per element; the primitives drop the sweep once a pinned React Aria hears them all.

Implementation: `src/primitives/actions.ts`
Verification: `e2e/transition-sweep.spec.ts`

### UIC-PRIMITIVES-3.3 - A custom boundary on a scrolled page

A popover given a `boundaryElement` (the dock panel's user menu, a completion list) shall take all the room between its anchor and that boundary however far the page is scrolled. React Aria 3.53 adds the page's scroll to a custom boundary's place, so the room came out too small by the scroll, down to a menu of no height; the primitives hand it a stand-in that reports the place it compares with.

Implementation: `src/primitives/overlays.ts`, `src/utils/overlay-boundary.ts`
Verification: `e2e/dock-panel.spec.ts`

### UIC-PRIMITIVES-3.4 - A closed popover takes no press

While a closed popover's exit animation runs (`data-exiting`), its surface shall be `inert`: a second press, a hover or a key acts on nothing in it. This holds for every surface the library draws with React Aria's popover: popovers, menus and submenus, select and combobox lists, calendars and their month and year lists, and completion lists. A parent menu stays usable while only its submenu leaves.

Implementation: `src/primitives/overlays.ts`
Verification: `e2e/overlay-placement.spec.ts`

### UIC-PRIMITIVES-3.5 - Overlays under CSS zoom

Where the page root, the body or the portal container carries CSS `zoom`, every overlay React Aria places (popovers, menus, selects, comboboxes, pickers, hover cards and tooltips, with their arrows) shall open beside its anchor, as wide as its trigger where it matches it, and inside the window, as it does without zoom. The zoom is read from `currentCSSZoom`; a browser that does not report it places overlays as React Aria does. React Aria 3.53 measures in viewport pixels and writes them as CSS pixels, which `zoom` multiplies again; the primitives rewrite each length before it is painted.

Implementation: `src/primitives/overlays.ts`, `src/utils/overlay-placement.ts`
Verification: `e2e/overlay-placement.spec.ts`

### UIC-PRIMITIVES-3.6 - Control+Enter in a dialog

Inside a dialog, the building blocks React Aria presses with Enter (`Button`, `ToggleButton`, `Group` and `DateInput` around date segments, `GridListItem`, and a table's `Row`, `Cell` and `Column`) shall leave Enter pressed with Control or Command to the dialog's primary action ([UIC-DIALOG-6.1](DIALOG.md#uic-dialog-61---controlenter)): they neither act on it nor consume it, while the caller's own `onKeyDown` on them hears it as any other key. Outside a dialog they take it as React Aria does.

Implementation: `src/primitives/actions.ts`, `src/primitives/collections.ts`, `src/primitives/dates.ts`, `src/utils/primary-action-keys.tsx`
Verification: `src/components/dialog/dialog-control-shortcuts.test.tsx`

### UIC-PRIMITIVES-3.7 - Focus after an opener that is gone

When a popover surface, a dialog, a drawer or the command palette closes and the element focused at its opening cannot take focus back, because what the reader did in it disabled, removed or hid that element (itself or a box around it), focus shall move to the next control after it that can take focus, else to the nearest before it, inside the dialog around it when there is one. An opener inside a menu is stood for by the control that opened the menu. An opener in another document (a same-origin frame or a popup window), which React Aria does not see, gets focus back. Focus that moved elsewhere meanwhile, or a dialog's `finalFocus`, keeps its place. The neighbours are noted at the opening, at most 8 on each side, and used two frames after the surface left, once React Aria's own return had its turn.

Implementation: `src/utils/opener-recovery.ts`, `src/utils/use-opener.ts`, `src/primitives/overlays.ts`, `src/components/dialog/dialog-surface.tsx`, `src/components/drawer/drawer.tsx`, `src/components/command-palette/command-palette.tsx`
Verification: `src/utils/opener-recovery.test.tsx`, `e2e/drawer.spec.ts`

### UIC-PRIMITIVES-3.8 - Focus back from an inner popover

When a popover opened from a control inside a dialog (another popover's included) closes, focus shall return to that control even when the dialog takes focus for itself in between. React Aria focuses a dialog a second time half a second after it opened, for VoiceOver, when focus is on the page, as it is while the inner popover fades out; without this, a popover opened and closed quickly left focus on the dialog, at its start. The guard ends in the frame after the popover left the page, and a press in the dialog meanwhile keeps the focus it moved.

Implementation: `src/utils/opener-recovery.ts`, `src/primitives/overlays.ts`
Verification: `src/utils/opener-recovery.test.tsx`, `e2e/popover-coverage.spec.ts`

### UIC-PRIMITIVES-3.9 - Select all in long and sectioned collections

Selecting every item of a multiple selection collection, and taking one item out again, shall cost one pass over its items, whatever its sections and its drag and drop: each item and section is visited once and the keys are kept until the collection or its selection changes. The selected keys are those of every item that is not disabled, items an autocomplete has filtered out included. React Stately 3.51 doubles the work with each further section and builds the keys again for every selected row of a collection that reorders, so 25 sections or 2,000 rows froze the page.

Implementation: `src/primitives/collections.ts`
Verification: `test/select-all.test.tsx`, `src/components/list-row/list-view.test.tsx`, `src/components/table/use-table-reorder.test.tsx`

### UIC-PRIMITIVES-3.10 - An exit that is cancelled

A popover surface, tooltip or modal shall leave the page when an animation of its exit is cancelled, because its rule stopped applying (a theme or reduced motion set as it closes) or the element was hidden, as it does when the animation ends. React Aria 3.53 drops the end of the exit then, which left the closed overlay drawn on the page and, for a modal, over it; the primitives make a cancelled animation count as ended until React Aria does.

Implementation: `src/utils/settle-animations.ts`, `src/primitives/overlays.ts`
Verification: `e2e/popover.spec.ts`, `e2e/dialog.spec.ts`

### UIC-PRIMITIVES-3.11 - Searched lists in another tree

Where a search field keeps the focus over a list it narrows (the command palette, a searched select, a filterable menu, the chat history menu), its keys shall reach the highlighted entry in a shadow root, a same-origin frame or a popup window as they do in the page: the arrow keys move on, Enter chooses the entry and Escape closes. React Aria 3.53 looks the entry up in the script's document only and drops the key; in another tree the primitives have the field's handlers look it up there until React Aria does.

Implementation: `src/primitives/menus.ts`
Verification: `e2e/portal-window.spec.ts`

### UIC-PRIMITIVES-3.12 - Overlays in another window's scrolled document

In a same-origin frame or a popup window, every overlay React Aria places shall open beside its anchor however far that document and the page are scrolled, whether its container is the body or a positioned element, as it does in the page. React Aria 3.53 takes such an overlay's containing block for the script's own page, so it opened too high by the scroll; the primitives rewrite each length before it is painted.

Implementation: `src/primitives/overlays.ts`, `src/utils/overlay-placement.ts`
Verification: `e2e/portal-window.spec.ts`

### UIC-PRIMITIVES-3.13 - The focused item of a virtualized collection

A virtualized list, tree, table, board cell, menu or picker list shall keep drawing its focused item, and the focus on it, when items are added above it, however many, so Enter acts on the item the reader chose. End, Home and the page keys shall reach their item however far the collection was scrolled. React Stately 3.51 loses an item that is pushed out of the area it laid out and stops looking for one beyond that area; the library's layouts find it until a pinned version does.

Implementation: `src/utils/measured-layout.ts`, `src/utils/list-virtualizer.tsx`, `src/utils/measured-list-virtualizer.tsx`
Verification: `src/utils/measured-layout.test.tsx`, `e2e/tree.spec.ts`

### UIC-PRIMITIVES-3.14 - Focus after a `Suspense` fallback

An open dialog, drawer, popover, menu or list that a `Suspense` boundary around it hides while something beside it loads shall have the focus back on the element that held it when it returns, so the arrow keys, Tab and Escape reach it as before. Focus that is already in the overlay stays where it is.

Implementation: `src/utils/overlay-focus.ts`, `src/primitives/overlays.ts`, `src/components/dialog/dialog-presentations.tsx`
Verification: `e2e/portal-window.spec.ts`

### UIC-PRIMITIVES-3.15 - Arrow chords of the browser

An arrow key held with Alt, Control or Command (Alt with Left is Back, Command with Left too) shall do what the browser does and move no focus in toolbars, toggle groups, segmented choices, outlines, dock panel launchers, annotation margins, state sequences, PIN cells, tags inputs, cascader panels and diagram nodes, and so shall Home and End with one of them; a component whose spec names such a chord, such as Alt with an arrow in a diagram, keeps that one. React Aria 3.53 moves focus in a toolbar and a toggle group whatever is held.

Implementation: `src/utils/is-free-edit-key.ts`, `src/utils/toolbar-caret-keys.tsx`, `src/primitives/actions.ts`
Verification: `src/utils/modified-arrows.test.tsx`
