# Outline

`Outline` lists a document's headings as a navigation landmark of nested links, for a long document, a specification or a help page. It marks the heading being read, either from the caller or by following the scroll of the viewport that holds the document ([`useScrollSpy`](SCROLL-REGION.md#uic-scroll-region-45---scroll-spy)); following an entry scrolls its heading into view; sections collapse and expand; and entries can carry their outline numbers ([`formatOutlineNumber`](OUTLINE-NUMBER.md)). Headings are plain data in document order (`id`, `label`, `level`); the outline nests them itself.

## UIC-OUTLINE-1 - Structure

### UIC-OUTLINE-1.1 - Navigation landmark

`Outline` shall render a `<nav>` named by `aria-label`, by `aria-labelledby`, or else by the provider's `outline` string. It holds an ordered list (`ui-outline__list`, `<ol>`) of the top entries; each entry is a `ui-outline__item` `<li>` publishing its heading's level in `data-level`, whose `ui-outline__row` holds a link (`ui-outline__link`, `<a href="#id">`) to the heading, with the heading's `label` in `ui-outline__label`, followed by the list of its own entries, if any.

Implementation: `src/components/outline/outline.tsx`, `src/core/strings/content.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-1.2 - Nesting

Each heading shall nest under the nearest heading before it with a lower level, so a skipped level nests one step deeper, and a heading with no lower-level heading before it is a top entry. The numeric lower bound starts a new top entry as well.

Implementation: `src/components/outline/outline-tree.ts`
Verification: `src/components/outline/outline.test.tsx`

### UIC-OUTLINE-1.3 - Numbering

`isNumbered` shall publish `data-numbered` and start each link with the entry's number in `ui-outline__number`, written by `formatOutlineNumber` from the entry's position among its siblings at each depth, with `numberOptions` (styles, start, separator), and separated from the label by a space, so the number is part of the link's name.

Implementation: `src/components/outline/outline.tsx`, `src/utils/outline-number.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-1.4 - Loading and empty

`loadingState` (either value) shall set `data-loading` on the outline, and `aria-busy="true"` while it shows headings; without headings it is not busy, which would hold back the loading notice's announcement. An outline without headings shows a small [Empty State](EMPTY-STATE.md) (also `ui-outline__empty`): a loading one reading the provider's `loading` string while loading, else `emptyState`, and nothing without it.

Implementation: `src/components/outline/outline.tsx`, `src/utils/scroll-geometry.ts`
Verification: `src/components/outline/outline.test.tsx`, `src/utils/scroll-geometry.test.ts`, `e2e/outline.spec.ts`

## UIC-OUTLINE-2 - Current heading

### UIC-OUTLINE-2.1 - Marking the current heading

The current heading's link shall carry `aria-current="location"` and its item `data-current`; the items of the entries it nests under publish `data-current-within`, so a collapsed section still shows that it holds the reader's place. The current heading is `currentKey` (controlled; `null` marks none) or held by the outline from `defaultCurrentKey` (none by default). Scroll tracking ([UIC-OUTLINE-2.2](#uic-outline-22---scroll-tracking)) and a followed entry ([UIC-OUTLINE-3.1](#uic-outline-31---following-an-entry)) make a heading current and report its id through `onCurrentKeyChange(id, { reason })`, `reason` being `scroll` for tracking and `follow` for a followed entry; a controlled outline shows it once the host passes it back. The heading tracking finds as the outline mounts is a baseline, not a change: it is reported to nobody, and shown only when neither `currentKey` nor `defaultCurrentKey` gave a start, so `defaultCurrentKey` holds until the tracked heading changes or the reader follows an entry.

Implementation: `src/components/outline/outline.tsx`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-2.2 - Scroll tracking

`viewportRef`, the scrolling element that holds the headings, shall make the current heading the one `useScrollSpy` reports over every heading's id: the last whose top has reached `trackingOffset` pixels (0 by default) below the viewport's top, the first before any has, and the last at the end. It updates as the viewport scrolls or resizes, as content inside it changes and as fonts load, and follows the ref to a viewport that mounts after the outline or replaces the previous one. Tracking runs whether or not `currentKey` is given; only a change of the tracked heading moves the current one. A followed entry stays current until the reader scrolls on: tracked changes are held back from the moment an entry is followed (the outline's own reveal scroll, which near the document's end may leave an earlier heading at the top) until the reader's next scroll gesture in the viewport, a wheel turn, a touch, a press or a key. Headings are looked up in the viewport's tree: its shadow root when it sits in one, else its document, so an outline embedded in a web component follows its own headings and never a heading with the same id outside that root.

Implementation: `src/components/outline/outline.tsx`, `src/components/scroll-region/use-scroll-spy.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-2.3 - Entries redraw on their own marks

Each entry shall render again only when one of its own marks changes: whether it is current, holds the current heading, is expanded, or is the tab stop. A new current heading renders the entries it leaves and reaches and the parents whose `data-current-within` changes; collapsing an entry renders that entry; a parent render with the same headings renders none. Measured in the unit test environment at 200 headings, a new current heading went from every entry to two. Focus kept in the outline (UIC-OUTLINE-4.1) is checked after the commit that redraws the entries, too.

Implementation: `src/components/outline/outline.tsx`
Verification: `src/components/outline/outline-renders.test.tsx`

## UIC-OUTLINE-3 - Navigation

### UIC-OUTLINE-3.1 - Following an entry

Following an entry's link with a plain primary click or Enter shall call `onNavigate(id)`, make the heading current, then scroll the element with that id into view, looked up in the tree of `viewportRef`'s element or, without one, of the outline's link (its shadow root, else its document), and, when the element has a `tabindex`, move focus to it without scrolling again, instead of the browser's fragment navigation; the address does not change. When `viewportRef`'s element holds the heading, only that element and the scrollers inside it move (`scrollToStartWithin`): each brings the heading to its start, its `scroll-margin-top` below the scroller's `scroll-padding-top`, measured in the scroller's own pixels under an ancestor scale, and following the scroller's `scroll-behavior`; the page and every scroller outside the viewport keep their positions. Without a viewport, or when it does not hold the heading, the heading scrolls with `scrollIntoView({ block: 'start' })`. A click with a modifier key or another button keeps the browser's behaviour (a new tab, a copied address), as does a click a handler already prevented.

Implementation: `src/components/outline/outline.tsx`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

## UIC-OUTLINE-4 - Collapse

### UIC-OUTLINE-4.1 - Section toggles

When any entry has entries under it, each row shall start with an extra-small [Expand Toggle](EXPAND-TOGGLE.md): entries with children get a toggle named by the provider's `sectionsIn` string for their label (`Sections in Design`), reporting `aria-expanded` and controlling their list (`aria-controls`), which is `hidden` while collapsed, and the link of such an entry, the outline's tab stop, reports `aria-expanded` too, so a reader on the link hears that the section opens and whether it is open; other entries get the toggle's empty placeholder, so labels stay aligned. An expanded entry's item publishes `data-expanded`. An outline with no nesting draws no toggles. When an update hides the entry holding focus under a collapsed ancestor, or removes its heading, focus shall move to the nearest shown entry: its closest shown ancestor, else the closest entry before it, else the first after it. Focus that had left the outline stays where it is.

Implementation: `src/components/outline/outline.tsx`, `src/core/strings/content.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-4.2 - Expanded entries

Every entry with children shall start expanded, unless `collapseBelowLevel` collapses those whose heading level is that level or deeper, or `defaultExpandedKeys` lists the ids to expand at first. A level rule also applies to headings that arrive later, until the reader toggles them. The reader's toggle of an entry is forgotten once its heading leaves the outline, so a heading that later arrives with the same id starts from these rules again. `expandedKeys` controls the expanded entries, and `onExpandedChange` receives the ids of every expanded entry after each toggle.

Implementation: `src/components/outline/use-outline-expansion.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

## UIC-OUTLINE-5 - Accessibility and hooks

### UIC-OUTLINE-5.1 - Keyboard and reading order

The outline shall be one tab stop, on one shown link: the entry focused last, else the current heading's entry or, while that is collapsed away, its closest shown ancestor, else the first entry; the other links and every toggle take `tabindex="-1"`, so Tab crosses the outline in one press. On a focused link, Down and Up move to the next and previous shown entry, Home and End to the first and last; Right expands a collapsed section and, on an expanded one, moves to its first entry; Left collapses an expanded section and otherwise moves to the entry it nests under; a typed letter moves to the next shown entry whose label starts with it, case and accents aside (`e` finds `Écoles`), and letters typed within half a second search for the whole text (the tree pattern, with links kept as links). Left and Right swap in a right-to-left locale. Enter follows a link; Enter and Space press a toggle, which a pointer still reaches. Entries of a collapsed section are out of the tab order and the accessibility tree.

Implementation: `src/components/outline/outline.tsx`, `src/components/outline/use-outline-keys.ts`
Verification: `src/components/outline/outline.test.tsx`, `e2e/outline.spec.ts`

### UIC-OUTLINE-5.2 - Hooks and caller attributes

`Outline` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref`, caller `data-*` attributes and the ARIA labelling attributes to its `<nav>`.

Implementation: `src/components/outline/outline.tsx`
Verification: `src/components/outline/outline.test.tsx`

## Hooks

| Hook                  | Kind      | Values | Description                                              |
| --------------------- | --------- | ------ | -------------------------------------------------------- |
| `ui-outline`          | root      |        | The navigation landmark (`<nav>`).                       |
| `ui-outline__empty`   | slot      |        | The loading or empty notice (also `ui-empty-state`).     |
| `ui-outline__list`    | slot      |        | A list of entries (`<ol>`): the top one, or a section's. |
| `ui-outline__item`    | slot      |        | One entry (`<li>`): its row, then its section's list.    |
| `ui-outline__row`     | slot      |        | The entry's toggle and link.                             |
| `ui-outline__link`    | slot      |        | The link to the heading (`<a>`).                         |
| `ui-outline__number`  | slot      |        | The entry's outline number, with `isNumbered`.           |
| `ui-outline__label`   | slot      |        | The heading's text.                                      |
| `data-numbered`       | attribute | `true` | On the root: entries carry their numbers.                |
| `data-loading`        | state     | `true` | On the root: headings are loading.                       |
| `data-level`          | state     |        | On an item: the heading's level.                         |
| `data-current`        | state     | `true` | On an item: its heading is the current one.              |
| `data-current-within` | state     | `true` | On an item: the current heading is in its section.       |
| `data-expanded`       | state     | `true` | On an item: its section is expanded.                     |
