# Text Diff

`TextDiff` shows the difference between two texts line by line: unified in one column, or split with the old text beside the new one. Changed lines carry their word changes, both sides carry line numbers, long unchanged runs fold behind buttons that show them, and the caller can draw widgets (comments, notes) under any line. A header counts the lines added and removed and moves between changes. It builds on the line and word diffs of [Diff](DIFF.md), on [Scroll Region](SCROLL-REGION.md) panes and, in the split layout, on [Synced Scroll](SYNCED-SCROLL.md). [Inline Text Diff](TEXT-DIFF.md) is the inline counterpart for one value.

## UIC-TEXT-DIFF-1 - Lines

### UIC-TEXT-DIFF-1.1 - Lines and changes

`TextDiff` shall compare `oldText` and `newText` with `diffLines` ([UIC-DIFF-1](DIFF.md#uic-diff-1---line-diff)) and draw each line as a row (`ui-text-diff__line`) publishing `data-change`: `unchanged` for a line both texts share, `removed` for a line only the old text has and `added` for a line only the new one has. A change is a run of removed lines followed by a run of added lines between unchanged runs. Each line knows its 1-based number in the old text and in the new text, a removed line having no new number and an added line no old number.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/diff-rows.ts`, `src/components/text-diff/text-diff-table.tsx`
Verification: `src/components/text-diff/diff-rows.test.ts`, `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.2 - Word changes

Within a change, the first removed line shall pair with the first added line, the second with the second, and so on. A paired line whose word diff (`diffWords`, [UIC-DIFF-2](DIFF.md#uic-diff-2---word-diff)) shares at least one word with its partner wraps each changed run in a `ui-text-diff__word` element; a line without a partner, or one that shares no word with it, has no word marks. Word diffs share one budget across the whole comparison: once the paired lines diffed by words reach 100,000 characters, counting both lines of each pair, a pair that would pass it has no word marks, so many long changed lines do not each take their own search.

Implementation: `src/components/text-diff/diff-rows.ts`, `src/components/text-diff/text-diff-table.tsx`
Verification: `src/components/text-diff/diff-rows.test.ts`, `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.3 - Unified layout

With `layout="unified"` (the default, published as `data-layout`), the lines shall form one table (`ui-text-diff__table`) inside one `ui-text-diff__pane` (`data-side="both"`), each change listing its removed lines before its added lines. A row holds two `ui-text-diff__number` cells (`data-side="old"`, then `data-side="new"`), a `ui-text-diff__marker` cell and a `ui-text-diff__content` cell whose `ui-text-diff__text` element is an `<ins>` for an added line, a `<del>` for a removed line and a `<span>` otherwise.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/text-diff-table.tsx`
Verification: `src/components/text-diff/diff-rows.test.ts`, `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.4 - Split layout

With `layout="split"`, a `ui-text-diff__panes` element shall hold two panes, `data-side="old"` then `data-side="new"`, each a table of its side's rows: a row holds one number cell, the marker cell and the content cell. Both tables list the same rows in the same order: an unchanged line on both sides, and the lines of a change side by side, where the side with fewer lines fills the rest with empty `ui-text-diff__filler` rows.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/diff-rows.ts`, `src/components/text-diff/text-diff-table.tsx`
Verification: `src/components/text-diff/diff-rows.test.ts`, `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.5 - Panes scroll together

The split panes shall scroll vertically together through `useSyncedScroll` with matched anchors ([UIC-SYNCED-SCROLL-1.2](SYNCED-SCROLL.md#uic-synced-scroll-12---matched-anchors)): the line, filler and fold rows of both panes, matched by their order, so a widget drawn on one side only shifts the panes by its height and they meet again at the next shared row. Rows are measured in each pane's own pixels, so the panes stay level under an ancestor `transform: scale()`. Each pane scrolls horizontally on its own.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/utils/use-synced-scroll.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.6 - Folded unchanged lines

An unchanged run shall keep `context` lines (3 by default) next to each change it touches and fold the rest into one `ui-text-diff__fold` row; the start and the end of the text keep no context, so a run before the first change keeps only its last lines. A run no longer than its context, and every line of two texts without a change, stay whole. The fold row holds a `ui-text-diff__expand` [Button](BUTTON.md) reading the provider's `textDiffShowLines` string with the hidden count; pressing it shows the whole run and moves focus to the first line it showed. Rows to focus, here and in [UIC-TEXT-DIFF-2.2](#uic-text-diff-22---moving-between-changes), are found in the diff's own tree (the shadow root holding it, else its document) and never outside the diff. In the split layout the old pane's fold row repeats the text, hidden from assistive technology, and the new pane's holds the button. Opened folds close again when either text changes.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/diff-rows.ts`, `src/components/text-diff/text-diff-table.tsx`, `src/core/strings/diff.ts`
Verification: `src/components/text-diff/diff-rows.test.ts`, `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.7 - Line widgets

`renderLineWidget(line)` shall be called with each drawn line (`change`, `oldNumber`, `newNumber`, `text`, `id`), and what it returns, unless nothing (`null`, `undefined`, a boolean or an empty string), draws in a `ui-text-diff__widget` row right under the line, its one cell spanning the table. In the split layout a line's widget draws once: in the new pane when the line has a new number, else in the old pane.

A widget belongs to one line of one pair of texts. Rerenders that keep `oldText` and `newText`, such as a new `renderLineWidget`, labels or the opening of a fold, keep each drawn widget's elements and their state. When either text changes, every widget is a new element, so an input's draft or an editor's history never carries over to a line of the new texts. A widget's elements also end when its line stops being drawn: the layout changes (the panes are other tables), `context` folds the line away or its chunk stands in again ([UIC-TEXT-DIFF-1.8](#uic-text-diff-18---long-diffs-draw-in-chunks)). A host that keeps a widget's state across those keeps it outside the widget, by the line's `id`: it names the line within the pair of texts, the same in both layouts and whatever folds; another pair of texts reuses ids for other lines, so the host keeps such state per pair of texts.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/text-diff-table.tsx`, `src/components/text-diff/diff-rows.ts`, `src/utils/use-generation.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `src/utils/use-generation.test.ts`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.8 - Long diffs draw in chunks

A table of more than 100 rows (lines, fillers and folds, after folding) shall draw its rows in chunks of 50, past the [automatic virtualization](TABLE.md#uic-table-73---virtualization) threshold: each chunk within a viewport of its pane's view draws its rows in a `tbody`, and every other chunk stands in as a `ui-text-diff__window` body of one row whose one cell, spanning the table, holds its rows' markers and text, a line each, so the diff's text and find in page stay whole while a long diff mounts a few chunks. Both panes of a split diff draw the same chunks, so their rows stay level. A first render, on a server too, draws the first chunk and the current change's; once mounted, chunks draw as the reader scrolls and stand in again once left, unless they hold focus or an end of the selection. Moving to a change draws its chunk before focusing its row. A line widget ([UIC-TEXT-DIFF-1.7](#uic-text-diff-17---line-widgets)) draws only while its line's chunk does. Where `IntersectionObserver` is missing every chunk draws. The view is that of the nearest ancestor that scrolls vertically and clips its content, or else the page: a scroller as tall as its content, with no height bound, holds every chunk in its view, so it does not count. The view is chosen again when the rows move to another scroller, as when a layout switch replaces it, and when a scroller starts or stops clipping. A chunk holding an end of a selection that is not collapsed stays drawn as one holding focus does, since standing in replaces its nodes and would move the selection. A run that grows past 100 rows once mounted keeps drawn the chunks that hold as many rows as it had, at most the first two, until the view is first reported, so the rows it drew a moment ago never stand in for a frame, and thousands of rows arriving at once (a text that loads, a long fold that opens) draw no more than that.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/text-diff-table.tsx`, `src/utils/use-chunk-window.ts`
Verification: `src/components/text-diff/text-diff-renders.test.tsx`, `src/utils/use-chunk-window.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-1.9 - Line direction

Each line's text cell, and each stand-in's, shall carry `dir="auto"`, so a line takes the direction of its own first strong character: on a right-to-left page a code line still reads left to right, and an Arabic or Hebrew line right to left on any page.

Implementation: `src/components/text-diff/text-diff-table.tsx`
Verification: `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

## UIC-TEXT-DIFF-2 - Summary and navigation

### UIC-TEXT-DIFF-2.1 - Summary

A `ui-text-diff__header` shall lead the diff with a `ui-text-diff__summary` holding two `ui-text-diff__count` elements, `+n` added lines (`data-change="added"`) and `−n` removed lines (`data-change="removed"`), hidden from assistive technology, followed by the provider's `textDiffSummary` string, visually hidden.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/core/strings/diff.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-2.2 - Moving between changes

A `ui-text-diff__navigation` element in the header shall hold `ui-text-diff__previous` and `ui-text-diff__next` [Icon Buttons](BUTTON.md), named by the provider's `textDiffPreviousChange` and `textDiffNextChange` strings. Before any move, Next goes to the first change and Previous is disabled; Previous is disabled at the first change and Next at the last, and both with no change. Moving to a change publishes `data-current` on its rows and focuses its first row: in the split layout its first added line in the new pane, or its first removed line when it adds none. The current change resets when either text changes; the state that follows a comparison keeps one setter while the comparison stays the same. A setter from an earlier comparison leaves the current change alone.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/components/text-diff/text-diff-table.tsx`, `src/core/strings/diff.ts`, `src/utils/use-state-for.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `src/utils/use-state-for.test.ts`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-2.3 - Keyboard

While focus is inside the diff, `n` shall move to the next change and `p` to the previous one, as the buttons do, in either case (Caps Lock sends `N` and `P`) and, on a layout without Latin letters, from the keys in their place. Keys pressed with Alt, Control or Meta, inside a line widget, or in a text input, select or editable element are left alone. Moving between changes, by key or button, and opening a fold draw again only the rows whose state changed (the rows of the change left and the change reached, or the fold and the lines it shows): the rows are memoized on their line and plain values, so `renderLineWidget` runs again only for those rows while the caller keeps it stable (`useCallback`).

Implementation: `src/components/text-diff/text-diff.tsx`
Verification: `src/components/text-diff/text-diff.test.tsx`, `src/components/text-diff/text-diff-renders.test.tsx`, `e2e/text-diff.spec.ts`

## UIC-TEXT-DIFF-3 - Accessibility

### UIC-TEXT-DIFF-3.1 - Rows that read as changes

Each line row's marker cell shall show `+` or `−` hidden from assistive technology beside the provider's `textDiffLine` string, visually hidden, which names the change and the line's numbers on the sides the table draws (`Added, new line 12`; `Unchanged, old line 3, new line 5`). The number cells' digits are hidden from assistive technology, an added or removed line's text is a native `<ins>` or `<del>`, and filler rows are hidden from assistive technology. Line rows take focus only from the navigation (`tabIndex` -1).

Implementation: `src/components/text-diff/text-diff-table.tsx`, `src/core/strings/diff.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-3.2 - Named, focusable panes

The root shall be a `role="group"` taking the caller's labelling props. Each pane's scrolling viewport is a focusable (`tabIndex` 0) `role="group"` named by the provider's `textDiffLines` string in the unified layout, and by its `valueBefore` and `valueAfter` strings for the old and the new pane, so a keyboard reader can scroll it.

Implementation: `src/components/text-diff/text-diff.tsx`, `src/core/strings/diff.ts`, `src/core/strings/history.ts`
Verification: `src/components/text-diff/text-diff.test.tsx`, `e2e/text-diff.spec.ts`

### UIC-TEXT-DIFF-3.3 - Hooks and caller attributes

`TextDiff` shall carry the hooks below, append the caller's `className`, and forward `id`, `ref`, caller `data-*` attributes and labelling props to its root.

Implementation: `src/components/text-diff/text-diff.tsx`
Verification: `src/components/text-diff/text-diff.test.tsx`

## Inline Text Diff

`InlineTextDiff` shows a change to a text value inline: the unchanged context as plain text, the removed run and the added run, in reading order and in the flow of the text around it. `createInlineTextDiffExcerpt` builds its segments for one contiguous change, and `createInlineWordDiff` for every changed run of words ([Diff](DIFF.md)). It is read-only output with no states.

## UIC-TEXT-DIFF-4 - Segments

### UIC-TEXT-DIFF-4.1 - One contiguous change

`splitTextDiff(before, after)` shall split two values around their one contiguous change, comparing code points: the longest common prefix, the removed middle of `before`, the added middle of `after`, and the longest common suffix that does not overlap the prefix.

Implementation: `src/components/text-diff/inline-word-diff.ts`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`, `e2e/text-diff-inline-text-diff.spec.ts`

### UIC-TEXT-DIFF-4.2 - Bounded excerpt

`createInlineTextDiffExcerpt(before, after)` shall return `text`, `removed`, `added` and `text` segments in that order, leaving out empty ones, so a first value is one added run and a cleared value one removed run. Context keeps at most 24 characters on each side (the characters nearest the change) and each run at most 100, a cut marked with `…`; `context` and `run` options change the limits. Limits count whole Unicode code points. A limit below one keeps none of that text and adds no `…`, so `context: 0` shows the change alone.

Implementation: `src/components/text-diff/inline-word-diff.ts`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`, `e2e/text-diff-inline-text-diff.spec.ts`

### UIC-TEXT-DIFF-4.3 - Word changes

`createInlineWordDiff(before, after)` shall return a segment for each hunk of `diffWords(before, after)` (UIC-DIFF-2), in order and uncut: equal text as `text`, deleted text as `removed` and inserted text as `added`, so a value edited in several places shows each change in place, its removed run before its added run.

Implementation: `src/components/text-diff/inline-word-diff.ts`, `src/utils/diff.ts`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`, `e2e/text-diff-inline-text-diff.spec.ts`

## UIC-TEXT-DIFF-5 - Rendering

### UIC-TEXT-DIFF-5.1 - Semantic runs

`InlineTextDiff` shall render a `<span>` root holding its `segments` in order: a removed run as a native `<del>` in the `ui-inline-text-diff__removed` slot, an added run as a native `<ins>` in the `ui-inline-text-diff__added` slot and unchanged context as plain text. The change is in the markup, not only in a color, and the diff has no role or accessible name of its own.

Implementation: `src/components/text-diff/inline-text-diff.tsx`, `labs/reference/text-diff.css`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`, `e2e/text-diff-inline-text-diff.spec.ts`

### UIC-TEXT-DIFF-5.2 - Text only

Every segment shall render as text: markup inside a value shows as its characters and never becomes an element.

Implementation: `src/components/text-diff/inline-text-diff.tsx`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`

### UIC-TEXT-DIFF-5.3 - Hooks and caller attributes

`InlineTextDiff` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id` to its root.

Implementation: `src/components/text-diff/inline-text-diff.tsx`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`

### UIC-TEXT-DIFF-5.4 - Final view

`view="final"` shall show the text after the change without marking it: no `<del>` or `<ins>`, removed text left out. It shows `finalText` when given, else the unchanged and added segments joined in order, which is the whole final text only for uncut segments such as `createInlineWordDiff`'s; an excerpt from `createInlineTextDiffExcerpt` cuts its context, so a host passes the full value as `finalText` with one. Whitespace and line breaks are kept as characters (the reference sheet keeps them with `white-space: pre-wrap`). `view="changes"`, the default, shows the runs as UIC-TEXT-DIFF-5.1 says. The root publishes the view in `data-view`; the host supplies the control that switches it.

Implementation: `src/components/text-diff/inline-text-diff.tsx`, `labs/reference/text-diff.css`
Verification: `src/components/text-diff/inline-text-diff.test.tsx`, `e2e/text-diff-inline-text-diff.spec.ts`

## Hooks

| Hook                           | Kind      | Values / Meaning                |
| ------------------------------ | --------- | ------------------------------- |
| `ui-text-diff`                 | root      |                                 | The `role="group"` element holding the header and the panes.                        |
| `ui-text-diff__header`         | slot      |                                 | The summary and the navigation.                                                     |
| `ui-text-diff__summary`        | slot      |                                 | The added and removed counts.                                                       |
| `ui-text-diff__count`          | slot      |                                 | One count, `+n` or `−n`.                                                            |
| `ui-text-diff__navigation`     | slot      |                                 | The previous and next change buttons.                                               |
| `ui-text-diff__previous`       | slot      |                                 | The previous change button (also `ui-button`).                                      |
| `ui-text-diff__next`           | slot      |                                 | The next change button (also `ui-button`).                                          |
| `ui-text-diff__panes`          | slot      |                                 | The two panes of the split layout.                                                  |
| `ui-text-diff__pane`           | slot      |                                 | A scrolling pane (also `ui-scroll-region`).                                         |
| `ui-text-diff__table`          | slot      |                                 | A pane's `<table>` of rows.                                                         |
| `ui-text-diff__line`           | slot      |                                 | A line's row.                                                                       |
| `ui-text-diff__filler`         | slot      |                                 | An empty row padding the shorter side of a split change.                            |
| `ui-text-diff__number`         | slot      |                                 | A line number cell.                                                                 |
| `ui-text-diff__marker`         | slot      |                                 | The cell with the `+` or `−` mark and the row's hidden description.                 |
| `ui-text-diff__content`        | slot      |                                 | The cell with the line's text.                                                      |
| `ui-text-diff__text`           | slot      |                                 | The line's text: `<ins>`, `<del>` or `<span>`.                                      |
| `ui-text-diff__word`           | slot      |                                 | A run of words a paired line changed.                                               |
| `ui-text-diff__fold`           | slot      |                                 | The row standing for folded unchanged lines.                                        |
| `ui-text-diff__expand`         | slot      |                                 | The button that shows folded lines (also `ui-button`).                              |
| `ui-text-diff__widget`         | slot      |                                 | The row of a line widget.                                                           |
| `ui-text-diff__window`         | slot      |                                 | A chunk of rows not drawn yet, standing in as one row of their text.                |
| `data-layout`                  | attribute | `unified`, `split`              | On the root: one column or two panes.                                               |
| `data-side`                    | state     | `old`, `new`, `both`            | On a pane (`old`, `new` or `both`) or a number cell (`old`, `new`): the side shown. |
| `data-change`                  | state     | `added`, `removed`, `unchanged` | On a line row (`added`, `removed`, `unchanged`) or a count (`added`, `removed`).    |
| `data-current`                 | state     | `true`                          | On the rows of the change the reader moved to.                                      |
| `ui-inline-text-diff`          | root      |                                 | The `<span>` holding the runs.                                                      |
| `data-view`                    | attribute | `changes`, `final`              | What the diff shows.                                                                |
| `ui-inline-text-diff__removed` | slot      |                                 | The removed run's `<del>`.                                                          |
| `ui-inline-text-diff__added`   | slot      |                                 | The added run's `<ins>`.                                                            |
