# Status Dot

A small dot in a tone's fill that a widget draws on the thing it is about, such as a tab or a tree row with unsaved changes. It never stands without its words. The [Status Dot lab](../labs/status-dot.html) shows every tone.

## UIC-STATUS-DOT-1 - Dot

### UIC-STATUS-DOT-1.1 - Words

`StatusDot` shall render a `ui-status-dot` root that takes `id`, `className` and a `ref`, and publishes `tone` (`info` by default, `neutral`, `success`, `warning` or `danger`) as `data-tone`. It is an image named by `description` unless `isDescribedElsewhere` says the widget it sits on reads those words in its own description, when it is hidden from assistive technology. Either way the description shows as its tooltip while the pointer rests on it.

Implementation: `src/components/status-dot/status-dot.tsx`, `src/components/status-dot/status-dot-hooks.ts`, `src/components/status-dot/index.ts`, `src/index.ts`
Verification: `src/components/status-dot/status-dot.test.tsx`

### UIC-STATUS-DOT-1.2 - Look

The reference stylesheet shall draw a 6 pixel round dot in the tone's fill, which takes no room beyond its own and lines up with the middle of the text beside it.

Implementation: `labs/reference/status-dot.css`
Verification: `e2e/status-dot.spec.ts`

## Hooks

| Hook            | Kind      | Values                                            | Description                 |
| --------------- | --------- | ------------------------------------------------- | --------------------------- |
| `ui-status-dot` | root      |                                                   | The dot (`<span>`).         |
| `data-tone`     | attribute | `neutral`, `info`, `success`, `warning`, `danger` | The tone it is filled with. |
