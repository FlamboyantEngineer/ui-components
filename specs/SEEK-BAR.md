# Seek Bar

A progress bar the reader moves, as the timeline of a player or the frame of an animation: a slider drawn as the [progress bar](PROGRESS-BAR.md)'s track with a thumb. The [Seek Bar lab](../labs/seek-bar.html) shows a range, steps, every size and a disabled bar.

## UIC-SEEK-BAR-1 - Slider

### UIC-SEEK-BAR-1.1 - Position

`SeekBar` shall render a `ui-seek-bar` root around React Aria's slider, taking `id` and `className`, bound to `value` in a range from `minValue` (0 by default) to `maxValue` (100 by default), or with `stepCount` to one of that many steps from 0. A click on the track puts the position under the pointer, among steps the nearest one, and a drag follows the pointer from the press on, held to the ends; each new position goes to `onChange`, only when it differs from `value`, and the one where the drag or key press ended to `onChangeEnd`. A `value` outside the bounds shows at the nearest end, and one that is no number at the start; neither is written back. Bounds that are no finite number read as the progress bar reads them ([UIC-PROGRESS-BAR-1.5](PROGRESS-BAR.md): a minimum falls back to 0, a maximum to the minimum), and a range wider than the largest number still maps the whole track, its slider working in halves of the bounds, so a key moves it at least twice `step`.

Implementation: `src/components/seek-bar/seek-bar.tsx`, `src/components/seek-bar/seek-bar-hooks.ts`, `src/components/seek-bar/index.ts`, `src/index.ts`
Verification: `src/components/seek-bar/seek-bar.test.tsx`, `e2e/seek-bar.spec.ts`

### UIC-SEEK-BAR-1.2 - Keys and words

With focus, the arrow keys shall move the thumb one step (`step`, the grid the position moves on, 1 by default, or one among steps), Page Up and Page Down further and Home and End to the ends. The thumb is a slider named by `label`, whose value text is what `formatPosition` writes, without it the percentage of the range, or `3 of 10` among steps. `showLabel` (true by default) shows the label in `ui-seek-bar__label` above the bar and `showValue` (false by default) the value text in `ui-seek-bar__value`, both in `ui-seek-bar__header`, which assistive technology skips since the slider reads them.

Implementation: `src/components/seek-bar/seek-bar.tsx`
Verification: `src/components/seek-bar/seek-bar.test.tsx`

### UIC-SEEK-BAR-1.3 - Still bar

A bar with `isDisabled`, or with one place only (a range without span, a single step), shall publish `data-disabled` and take no press, drag or focus. A bar of no steps (a `stepCount` below 1 or that is no number) is still and names no position: its value text is `0 of 0`.

Implementation: `src/components/seek-bar/seek-bar.tsx`
Verification: `src/components/seek-bar/seek-bar.test.tsx`

### UIC-SEEK-BAR-1.4 - Look

`size` (`md` by default, `sm` or `lg`) shall publish `data-size`. The reference stylesheet draws the progress bar's track of that size (4, 6 or 8 pixels) with the accent fill up to a round thumb of 10, 14 or 16 pixels in the slider's look, inside a press target as tall as a control of that size, with the thumb kept inside the bar's width. Keyboard focus rings the thumb, and a still bar is dimmed.

Implementation: `labs/reference/seek-bar.css`
Verification: `e2e/seek-bar.spec.ts`

## Hooks

| Hook                  | Kind      | Values           | Description                                        |
| --------------------- | --------- | ---------------- | -------------------------------------------------- |
| `ui-seek-bar`         | root      |                  | The slider group.                                  |
| `data-size`           | attribute | `sm`, `md`, `lg` | The bar's size.                                    |
| `data-disabled`       | state     | `true`           | The bar is disabled or has one place only.         |
| `ui-seek-bar__header` | slot      |                  | The label and value above the bar.                 |
| `ui-seek-bar__label`  | slot      |                  | The visible label.                                 |
| `ui-seek-bar__value`  | slot      |                  | The position's words.                              |
| `ui-seek-bar__track`  | slot      |                  | The track, which takes presses (React Aria).       |
| `ui-seek-bar__fill`   | slot      |                  | The part of the track before the thumb.            |
| `ui-seek-bar__thumb`  | slot      |                  | The thumb (React Aria).                            |
| `data-orientation`    | state     | `horizontal`     | On the track and fill (React Aria).                |
| `data-hovered`        | state     | `true`           | On the track, fill or thumb: hovered (React Aria). |
| `data-dragging`       | state     | `true`           | On the thumb: being dragged (React Aria).          |
| `data-focused`        | state     | `true`           | On the thumb: focused (React Aria).                |
| `data-focus-visible`  | state     | `true`           | On the thumb: keyboard focus (React Aria).         |
