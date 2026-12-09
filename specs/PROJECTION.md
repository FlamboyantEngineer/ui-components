# Projection

`ProjectionProvider`, `ProjectionContent` and `ProjectionOutlet` render content declared in one place of the React tree at a named outlet elsewhere under the same provider, without a DOM portal: a page can put its own tools in a shared toolbar, or a panel its actions in a shared footer, while keeping the state and callbacks of the component that declares them. The three components render no element of their own, so they have no hooks; the projected content renders exactly as it would in place.

## UIC-PROJECTION-1 - Slots

### UIC-PROJECTION-1.1 - Projected rendering

`ProjectionContent` shall render nothing where it is declared and publish its children to the slot named by `slot` in the nearest `ProjectionProvider`. Every `ProjectionOutlet` with that `slot` under the same provider shall render the published children in its place, with no wrapper element.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.2 - Declaring component keeps ownership

Projected content shall keep the state and callbacks of the component that declares it: when that component updates, the outlet renders the new content, and state inside the projected content survives the update. Publishing re-renders the outlets only, never the declaring component.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.3 - Fallback

`ProjectionOutlet` shall render its `fallback` while its slot has no content: before any `ProjectionContent` for it mounts, after the last one unmounts, and while the current one has no children. Under a `ProjectionProvider` the server render and hydration draw nothing at the outlet, neither content nor fallback: content publishes in a layout effect, which the server never runs, so projected content is not in the server HTML, and the fallback appears only once the client knows the slot is empty, never flashing in place of content that is about to arrive. A render that starts on the client draws nothing at the outlet in its first commit, whose layout effects publish the content, and shows the content or the fallback in the render that follows, before the first paint, so a fallback never mounts (and never runs its effects or announces itself) for a slot that has content.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.4 - Several declarations for one slot

When several `ProjectionContent` elements publish to one slot, the outlet shall render the most recently mounted one. An update to an earlier one does not bring it to the top; when the top one unmounts, the outlet renders the previous one again. Changing `slot` moves the content to the new slot.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.5 - Context at the outlet

Projected content shall render in the outlet's place in the React tree, so it reads React context from the outlet's ancestors, not from the declaring component's.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.6 - Without a provider

Without a `ProjectionProvider` above, `ProjectionContent` shall render its children in place and `ProjectionOutlet` its fallback, so a component that projects its tools still works in isolation.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`, `e2e/projection.spec.ts`

### UIC-PROJECTION-1.7 - Scoped providers

A `ProjectionProvider` given `slots` shall own only those slots: `ProjectionContent` and `ProjectionOutlet` of any other slot below it reach the enclosing provider, as if the scoped one were not there, so a component can own a few private slots without hiding the host's own. Without an enclosing provider, a scoped provider owns every slot. Changing ownership of one slot preserves publisher order and mounted content in other slots whose owner stays the same.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`

### UIC-PROJECTION-1.8 - Reading a slot

`useProjectedContent(slot)` shall return the content `ProjectionOutlet` would render for `slot` without its fallback, or `undefined` while the slot has no content (no declaration, or one whose children are `null`, `undefined`, a boolean or an empty string), so a component can leave out the element that would hold it. Its content reads context from the component that renders it, as an outlet's does. Content is watched one slot at a time: a reader or outlet renders again only when its own slot changes, so a component may read one slot and publish new elements to another without the two feeding each other.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection.test.tsx`

### UIC-PROJECTION-1.9 - Publisher identity

The content an outlet or `useProjectedContent` renders shall be keyed by its publishing `ProjectionContent`, so React state inside it belongs to that publisher alone. Updates from the same publisher keep that state; when another publisher takes over the slot, when the top one leaves and an earlier one is restored, when the outlet changes `slot`, and when the outlet passes between content and its `fallback`, the newly shown content mounts afresh and inherits no state from what was shown before. An obscured publisher's content is unmounted while another one is shown and mounts afresh when restored.

Implementation: `src/components/projection/projection.tsx`
Verification: `src/components/projection/projection-owners.test.tsx`, `e2e/projection.spec.ts`
