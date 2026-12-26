# Popover

`Popover` is a dialog that floats against its trigger: an optional title and close button, then the reader's content, such as filters, a short form or details about a control. Unlike a [Dialog](DIALOG.md) it stays beside what opened it; unlike a [Tooltip](TOOLTIP.md) it may hold interactive content. It is built on React Aria's `DialogTrigger`, `Popover`, `OverlayArrow` and `Dialog`, which place it, flip it to stay in the viewport, move and contain focus, close it on Escape and outside presses, and return focus to the trigger. Its floating panel is shared with [Hover Card](HOVER-CARD.md), the anchored [Dialog](DIALOG.md#uic-dialog-82---anchored-dialog) and the [Preview Trigger](HOVER-CARD.md) popover.

## UIC-POPOVER-1 - Overlay

### UIC-POPOVER-1.1 - Trigger and opening

`PopoverTrigger` shall hold one pressable trigger, such as a `Button`, and a `Popover`, and add no element of its own. Pressing the trigger opens the popover, which renders in an overlay at the end of the document body as the `ui-popover` panel holding the `ui-popover__dialog` element with `role="dialog"`; the trigger reports it in `aria-expanded`. `isOpen` with `onOpenChange` on the trigger controls the popover, `defaultOpen` opens it at first, and `onOpenChange` reports each change the reader asks for. A closed popover renders nothing. A second press on a non-modal popover’s own trigger shall close it once, without a focus-leave close followed by reopening. This holds for controlled and uncontrolled triggers, including a popover that receives the same controlled state and an explicit anchor ref. A custom anchor changes placement, not which trigger toggles the popover.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-1.2 - Controlled popover and custom anchor

Outside a `PopoverTrigger`, `isOpen` with `onOpenChange` shall control the popover and `triggerRef` name the element it is placed against; Escape, outside presses and the close button report `onOpenChange(false)`. Inside a `PopoverTrigger`, `triggerRef` places the popover against another element than the trigger, which still opens it and receives focus on close.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-1.3 - Placement

`placement` (a `Placement`, `bottom` by default, such as `top`, `start`, `end` or `bottom start`) shall choose the side of the trigger the popover opens on, `offset` its distance from the trigger (`POPOVER_OFFSET`, 8 pixels, by default; `POPOVER_ARROW_OFFSET`, 7 pixels, with an arrow), `crossOffset` its shift along that side and `containerPadding` the space it keeps inside the viewport (12 pixels by default). The popover flips to the opposite side when it does not fit, unless `shouldFlip` is false. The panel publishes the resolved side in `data-placement`. Its height is limited inline (`max-height`) to the room on that side, and the stylesheet lets what does not fit scroll: in the panel, or, with an arrow, which stands outside the frame, in the `ui-popover__dialog`.

Implementation: `src/components/popover/popover.tsx`, `labs/reference/popover.css`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-1.4 - Arrow

`showArrow` shall render a `ui-popover__arrow` element (React Aria `OverlayArrow`) inside the panel, positioned against the trigger and publishing the resolved side in `data-placement`, so the stylesheet can point it at the trigger. Without it there is no arrow.

Implementation: `src/components/popover/popover.tsx`, `labs/reference/popover.css`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-1.5 - Layering and transitions

The panel shall carry the z-index of the `dropdown` overlay layer ([UIC-PORTAL-2.2](PORTAL.md#uic-portal-22---stacking)) as a functional inline style, so it stacks above modals and drawers and below tooltips and toasts; a `layerZIndex` from `PortalContainerProvider` or `PortalHost` applies. It publishes React Aria's `data-trigger` (`DialogTrigger` inside a trigger), and `data-entering` and `data-exiting` while its entry and exit animations run, staying mounted until the exit animation ends. While it exits, the panel is `inert`: it takes no presses or focus and is left out of the accessibility tree, so a second click cannot act on a popover that has closed, and focus still returns to the trigger. The reference placement examples shall reserve enough room for start placement with and without an arrow. Automatic flipping near viewport edges remains enabled; the reference arrow tip meets the trigger with no noticeable gap. Dialogs, sheets, drawers and command palettes opened from the panel stack above it ([UIC-DIALOG-1.2](DIALOG.md#uic-dialog-12---layering)).

Implementation: `src/components/popover/popover.tsx`, `labs/reference/popover.css`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`, `e2e/lab-layout-regressions.spec.ts`, `src/components/dialog/dialog-layers.test.tsx`

### UIC-POPOVER-1.6 - Match the trigger width

The panel shall publish its placement anchor's measured width as `--ui-trigger-width`. With `matchTriggerWidth` it shall publish `data-match-trigger-width` and follow the anchor’s border box, including changes to padding alone. When the element behind the same `triggerRef` changes, the open panel follows the replacement and its later resizes. It keeps its placement rules, focus and local content state. The reference sheet keeps its viewport limit. Without this option the host stylesheet continues to size the panel.

Implementation: `src/components/popover/popover.tsx`, `src/components/popover/use-popover-anchor.ts`, `src/components/portal/portal.tsx`, `labs/reference/popover.css`
Verification: `src/components/popover/popover.test.tsx`, `src/components/popover/popover-width.test.tsx`, `e2e/popover.spec.ts`

## UIC-POPOVER-2 - Dismissal and focus

### UIC-POPOVER-2.1 - Escape and outside presses

Escape pressed in the popover shall close it, unless `isEscapeDismissDisabled` is set or a component inside the popover handles it itself, by stopping it or by calling `preventDefault` (the next Escape it leaves alone closes the popover), and a press outside it shall close it, unless `shouldCloseOnInteractOutside` returns false for the element pressed.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-2.2 - Focus

When the popover opens, focus shall move to the element inside it that has `autoFocus`, otherwise to the dialog element; Tab and Shift+Tab then stay inside the popover, and when it closes focus returns to the element focused when it opened, usually the trigger.

For a controlled non-modal popover inside a `PortalHost` in a `DockPanelPane`, Escape shall return focus to the opener. A nested overlay returns to its own opener first. An outside press or another dialog that took focus keeps it, and the selected tab takes focus when the opener is disabled or removed as the popover closes. When the opener itself can no longer take focus, the next control after it does, else the nearest before it ([UIC-PRIMITIVES-3.7](PRIMITIVES.md#uic-primitives-37---focus-after-an-opener-that-is-gone)).

Implementation: `src/components/popover/popover.tsx`, `src/utils/use-focus-recovery.ts`
Verification: `src/utils/opener-recovery.test.tsx`, `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`, `e2e/popover-coverage.spec.ts`

### UIC-POPOVER-2.3 - Blocking the page

While a popover is open, the content outside it shall be hidden from assistive technology and inert, and page scrolling locked. With `isNonModal`, the popover leaves the page visible to assistive technology, reachable by the pointer and scrollable; an outside press does not close it by itself, but it closes when focus leaves both the popover and its own `PopoverTrigger` opener, or when the reader scrolls the page or an element holding its trigger after it opened. A scroll before the reader's first wheel, touch move, pointer press or key since it opened is the page's own, such as a reveal or focus scroll still settling, and leaves it open. A scroll finished before it opened, whose event arrives later with the position unchanged, leaves the new panel and its focus alone, and does not keep a later Escape or outside press from closing it. This holds for controlled and uncontrolled panels even when Escape follows an ignored scroll before React commits another render.

Implementation: `src/components/popover/popover.tsx`, `src/utils/use-scroll-close-guard.ts`, `src/utils/use-scroll-guarded-state.ts`
Verification: `src/components/popover/popover.test.tsx`, `src/components/popover/popover-scroll.test.tsx`, `e2e/popover.spec.ts`

## UIC-POPOVER-3 - Content

### UIC-POPOVER-3.1 - Title

`title` shall render as the dialog's level-2 heading in the `ui-popover__title` slot of a `ui-popover__header` row and name the dialog, unless `aria-label` or `aria-labelledby` names it instead. A popover without a title takes its name from either. The body publishes the title's heading level (2) to its content, so automatic headings in it, such as a `SectionHeader`, `Card` or `Disclosure` title, start at level 3 wherever the dialog was opened ([UIC-SECTION-HEADER-2.1](SECTION-HEADER.md#uic-section-header-21---automatic-heading-levels)).

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-3.2 - Close button

`showCloseButton` shall add a small `Button` in the `ui-popover__close` slot at the end of the header, named by the provider's `close` string and drawing its `close` glyph, that closes the popover like Escape. Without a title or close button there is no header.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

### UIC-POPOVER-3.3 - Body

The children shall render in the `ui-popover__body` slot after the header. Children given as a function receive `close`, which closes the popover. Without children there is no body.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`

### UIC-POPOVER-3.4 - Hooks and caller attributes

`Popover` shall carry the hooks below, append the caller's `className` to the panel, forward caller `data-*` attributes to the panel and `id`, `aria-label` and `aria-labelledby` to the dialog element, and keep its own hook values over caller attributes of the same name.

Implementation: `src/components/popover/popover.tsx`
Verification: `src/components/popover/popover.test.tsx`

### UIC-POPOVER-3.5 - Composed header

`PopoverHeader` shall group caller content, including a `PopoverTitle` and an optional `PopoverDescription`, in the popover body. `PopoverTitle` shall name the dialog with a level-2 heading unless `aria-label` or `aria-labelledby` names it instead. One `PopoverDescription` shall describe the dialog through its caller-supplied or generated ID while mounted, unless the popover supplies its own `aria-describedby`. These parts shall append caller classes and forward `id`, `ref` and caller `data-*` attributes.

Implementation: `src/components/popover/popover.tsx`, `src/components/popover/popover-parts.tsx`, `labs/reference/popover.css`
Verification: `src/components/popover/popover.test.tsx`, `e2e/popover.spec.ts`

## UIC-POPOVER-6 - Reserved scrollbar space

### UIC-POPOVER-6.1 - Consistent anchor spacing

A popover shall keep the same configured gap on every side with and without an arrow when scroll locking reserves a scrollbar gutter. Right-based positions against the document shall account for its actual containing width; positions inside another containing block shall use that block's geometry. Resizing shall update the correction without changing focus, dismissal or flipping behaviour.

Implementation: `src/components/popover/popover.tsx`, `src/components/popover/use-popover-gutter.ts`
Verification: `src/components/popover/use-popover-gutter.test.tsx`, `e2e/popover.spec.ts`

## Hooks

| Hook                       | Kind     | Values                           | Description                                                 |
| -------------------------- | -------- | -------------------------------- | ----------------------------------------------------------- |
| `ui-popover`               | root     | `popover-content`                | The floating panel (React Aria `Popover`).                  |
| `ui-popover__arrow`        | slot     |                                  | The arrow pointing at the trigger.                          |
| `ui-popover__dialog`       | slot     |                                  | The `role="dialog"` element.                                |
| `ui-popover__header`       | slot     | `popover-header`                 | The title and close button row.                             |
| `ui-popover__title`        | slot     | `popover-title`                  | The `<h2>` title.                                           |
| `ui-popover__description`  | slot     | `popover-description`            | The paragraph describing the dialog.                        |
| `ui-popover__close`        | slot     |                                  | The header close button (also `ui-button`).                 |
| `ui-popover__body`         | slot     |                                  | The body.                                                   |
| `--ui-trigger-width`       | property |                                  | Width of the placement anchor, in pixels.                   |
| `data-match-trigger-width` | state    | `true`                           | The panel follows the anchor width.                         |
| `data-placement`           | state    | `top`, `bottom`, `left`, `right` | The resolved side, on the panel and the arrow (React Aria). |
| `data-trigger`             | state    | `DialogTrigger`                  | On the panel inside a `PopoverTrigger`, what opened it.     |
| `data-entering`            | state    | `true`                           | On the panel while its entry animation runs (React Aria).   |
| `data-exiting`             | state    | `true`                           | On the panel while its exit animation runs (React Aria).    |
