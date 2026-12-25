# Floating Toolbar

`FloatingToolbar` is a toolbar floating over a box on the page, such as a selected text range in an editor: a [Toolbar Row](LAYOUT.md) in a non-modal popover that never takes focus as it opens or moves, so typing and selecting carry on beneath it. The editor decides when it shows and what it floats over; [Rich Text Editor](RICH-TEXT-EDITOR.md#uic-rich-text-editor-7---selection-toolbar)'s `SelectionToolbar` is built on it.

## UIC-FLOATING-TOOLBAR-1 - Contract

### UIC-FLOATING-TOOLBAR-1.1 - Placing

While `isOpen`, `FloatingToolbar` shall render a non-modal React Aria popover (`ui-floating-toolbar`) on the `dropdown` overlay layer against `triggerRef`, or against the viewport box `getTargetRect` gives when it gives one, at `placement` (`top start` by default), kept inside the viewport. Every placement, including centered and physically aligned placements, is measured again, at most once a frame, whenever anything on the page scrolls (such as the scroller holding the target), the window resizes or the trigger changes size, and whenever `targetKey` changes, as the caller changes it when its box moves otherwise (after a layout or a zoom). While the target box (the trigger's own without `getTargetRect`) is scrolled out of the viewport or out of any element around the trigger that scrolls or clips its overflow, the toolbar is not rendered, and it comes back with the box, unless focus is in the toolbar, which then stays (a toolbar closed with focus inside forgets it, so at its next opening it follows its target's box again); a null box keeps the last answer. Opening and moving it leave focus where it is, and it hides nothing of the page.

Implementation: `src/components/floating-toolbar/floating-toolbar.tsx`, `src/components/floating-toolbar/use-target-in-view.ts`, `src/components/floating-toolbar/box-in-view.ts`
Verification: `src/components/floating-toolbar/floating-toolbar.test.tsx`, `src/components/floating-toolbar/box-in-view.test.ts`, `e2e/floating-toolbar.spec.ts`

### UIC-FLOATING-TOOLBAR-1.2 - The row and focus

The popover shall hold a `ToolbarRow` (`ui-floating-toolbar__row`, beside `ui-toolbar-row` and the caller's `rowClassName`) named by `aria-label` or `aria-labelledby` and described by `aria-describedby` and `aria-details`, holding `children`, with arrow keys moving focus among them. `rowRef` reaches the row, so the caller can move focus into it, and `onFocus` and `onBlur` hear focus entering and leaving its controls. Escape during input method composition or already handled by a child remains with that control. An unhandled Escape inside the row calls `onClose`, and goes no further, for the caller to hide the toolbar and return focus.

Implementation: `src/components/floating-toolbar/floating-toolbar.tsx`
Verification: `src/components/floating-toolbar/floating-toolbar.test.tsx`, `e2e/floating-toolbar.spec.ts`

### UIC-FLOATING-TOOLBAR-1.3 - Hooks and caller attributes

`FloatingToolbar` shall carry the hooks below, append the caller's `className` to its root and forward caller `data-*` attributes to it.

Implementation: `src/components/floating-toolbar/floating-toolbar.tsx`
Verification: `src/components/floating-toolbar/floating-toolbar.test.tsx`

## Hooks

| Hook                       | Kind  | Values                                     | Description                                         |
| -------------------------- | ----- | ------------------------------------------ | --------------------------------------------------- |
| `ui-floating-toolbar`      | root  |                                            | The non-modal popover.                              |
| `ui-floating-toolbar__row` | slot  |                                            | Its toolbar row, alongside `ui-toolbar-row`.        |
| `data-placement`           | state | `top`, `bottom`, `left`, `right`, `center` | Side of the box the toolbar opened on (React Aria). |
