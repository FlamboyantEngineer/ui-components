# Hook Contract

The library ships behaviour and markup, never appearance. Every component exposes **hooks**: documented class names and data attributes that a host stylesheet selects. Hooks are public API and experimental until `1.0.0`; API changes use minor changesets during `0.x` development. Starting at `1.0.0`, renaming or removing a hook, an attribute value or a documented custom property requires a major version change ([CONTRIBUTING.md](../CONTRIBUTING.md#versioning)).

## UIC-HOOKS-1 - Classes

### UIC-HOOKS-1.1 - Root class

Every component shall put the class `ui-<component>` on its root element, where `<component>` is the component's name in kebab case (`ui-button`, `ui-dialog`). The root class is always present, whatever props the caller passes.

Implementation: `src/core/hooks.ts`
Verification: `src/core/hooks.test.ts`

### UIC-HOOKS-1.2 - Slot classes

A component shall mark each named part a stylesheet may need with the class `ui-<component>__<slot>` (`ui-button__icon`, `ui-dialog__footer`). A slot class is present whenever that part renders. Components declare their slots up front, in one `createHooks` call per component (a `<name>-hooks.ts` module when several modules write them), so an undeclared slot name is a type error and the component's slots are listed in one place. `npm run check:structure` rejects a second `createHooks` call with the same name.

Implementation: `src/core/hooks.ts`, `scripts/structure-rules.mjs`
Verification: `src/core/hooks.test.ts`

### UIC-HOOKS-1.3 - Caller class names

Every component shall accept `className` and append it after its root class. A caller class never replaces or removes a hook class.

Implementation: `src/core/hooks.ts`
Verification: `src/core/hooks.test.ts`

### UIC-HOOKS-1.4 - Swapped elements

When a caller swaps the element a component renders through a `render` prop ([COMPOSITION.md](COMPOSITION.md)), the props the component hands to `render` shall carry that element's hook classes and data attributes, so the caller's element keeps every hook once it spreads them.

Implementation: `src/utils/render-element.ts`
Verification: `src/utils/render-element.test.tsx`

### UIC-HOOKS-1.5 - shadcn/ui slot names

A component that matches a shadcn/ui component shall also mark its root and each part that has a shadcn/ui counterpart with that part's `data-slot` name (`data-slot="dialog-close"` beside `ui-dialog__close`), so selectors written for shadcn/ui markup apply to ours. The names are declared once, in the component's `createHooks` call, and listed in the Values column of the root and slot rows of its spec's hook table. Parts without a counterpart, and components without one, carry no `data-slot`. On a component's root, a caller's `data-slot` wins over the declared name, as in shadcn/ui, and so does the declared name of a part class in the caller's `className`: a part that renders another component (`ui-dialog__close` on a Button) carries the part's name (`dialog-close`) rather than the component's (`button`). React Aria's own `slot` prop is separate and unchanged.

Implementation: `src/core/hooks.ts`, `test/hooks.ts`
Verification: `src/core/hooks.test.ts`, `test/hooks.test.tsx`

### UIC-HOOKS-1.6 - Names a presentation gives shared parts

Where one family of parts is drawn by several shadcn/ui components, the presentation that draws them shall choose the parts' `data-slot` names, so each presentation carries its counterpart's names: a sheet's title is `sheet-title` and a context menu's item is `context-menu-item`, while the hook classes stay the family's (`ui-dialog__title`, `ui-menu-item`). The presentation wraps the parts in a `DataSlotNames` scope that names them by hook class, usually built with `prefixDataSlots`, which swaps the family's prefix (`dialog` to `sheet`) and can rename or drop single part words; each part reads its names with `useDataSlotHooks`. An inner scope's names win, and a presentation that draws the family's own names restores them for the parts inside it. A family's hook table lists every name its parts can carry; a family without names of its own (`TagGroup`) lists none, and the presentation's spec names them.

Implementation: `src/core/data-slot-names.tsx`, `src/core/hooks.ts`, `test/hooks.ts`
Verification: `src/core/data-slot-names.test.tsx`, `test/hooks.test.tsx`

## UIC-HOOKS-2 - Data attributes

### UIC-HOOKS-2.1 - Options

A component shall publish each visual option the caller chooses as a data attribute on its root: `data-variant`, `data-size`, and component-specific options such as `data-orientation` or `data-tone`. Values are the kebab-case words the component's spec lists. An option left at its default still publishes the default value, so the stylesheet never relies on an attribute being absent.

Implementation: `src/core/hooks.ts`
Verification: `src/core/hooks.test.ts`

### UIC-HOOKS-2.2 - States

A component shall publish each state as a data attribute that is present with the value `true` while the state holds and absent otherwise. Interaction and overlay states use these names, whichever building block produces them (`data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible`, `data-selected`, `data-disabled`, `data-invalid`, `data-required`, `data-readonly`, `data-open`, `data-expanded`, `data-entering`, `data-exiting`, `data-placement` and others); a building block that names a state differently is adapted in `src/primitives/` ([PRIMITIVES.md](PRIMITIVES.md)). States the library adds follow the same rule (`data-loading`, `data-dirty`).

Implementation: `src/core/hooks.ts`
Verification: `src/core/hooks.test.ts`

### UIC-HOOKS-2.3 - Caller data attributes

Every component shall forward the caller's `data-*` props to its root element, for tests, analytics and host behaviour, rendered as React renders a `data-*` prop: strings, numbers and booleans as text (`false` as `"false"`), while `null` and `undefined` omit the attribute. `BaseProps` types these values as `DataAttributeValue`, which includes `null`. When a caller attribute has the same name as a hook attribute the component writes, the component's value wins, including clearing the attribute when that hook value is `false`, `null` or `undefined`. Slot hooks clear the same way, for a slot element that also spreads caller props, so a component passes a state as a boolean in the hook data rather than writing the attribute itself.

Implementation: `src/core/hooks.ts`
Verification: `src/core/hooks.test.ts`

## UIC-HOOKS-3 - Styles

### UIC-HOOKS-3.1 - No stylesheet and no variables

Library modules shall import no stylesheet, depend on no styling package, and require no CSS custom property. A component renders correctly unstyled, with only browser defaults. The package includes reference stylesheets for its standalone labs; components never load them. Package metadata shall mark CSS as effectful while keeping JavaScript tree shakeable, so importing the reference stylesheet preserves it while unused JavaScript exports remain removable. The package ships ES modules only: each conditional export lists `types`, `import` and, last, a `default` condition that points at the same ES module, so resolvers that do not assert `import` (Node's `require(esm)`, Jest) still find it. Components may expose the measured custom properties described in UIC-HOOKS-3.2.

Implementation: `eslint.config.js`, `eslint-rules/index.js`, `scripts/check-package.mjs`, `package.json`
Verification: `test/bundle.test.ts`, `test/lint-rules.test.ts`, `test/package.test.ts`, `test/package-bundle.test.ts`, `e2e/accessibility.spec.ts`

### UIC-HOOKS-3.2 - Functional inline styles only

A component may set inline styles only for values it computes at runtime: positions, measured sizes, layout tracks (column widths, virtual offsets), layering and interaction locks. It may expose a measured value as a custom property named `--ui-<name>` (for example `--ui-trigger-width`), which its spec lists with kind `property`. Colors, spacing, borders, typography, shadows and every other visual property belong to the host stylesheet. Literal class names in library markup are hook classes only.

A surface the component drags by pointer sets its own `touch-action` inline, so a touch drag is not taken by the browser as a pan whatever the host stylesheet says: `none` on scrollbar and overview thumbs, split view handles, dashboard tile handles, calendar event bodies and edges, diagram canvases, the minimap, signature surfaces, table column resizers and number field sliders, `pan-y` on timeline items, and `pan-y pinch-zoom` on chart viewports and swiping carousels, whose drags only go sideways, so two fingers still zoom the page there. A linked chart's marks that move along y are parts of an SVG, on which browsers ignore `touch-action`, so they cancel the touch moves of a drag instead. The one exception is a toast, whose swipe shares its gesture with the scroll of an expanded stack laid out by the stylesheet: the reference toast stylesheet sets `none`, and `pan-y` on a horizontally swiped toast in an expanded region.

Implementation: `eslint-rules/index.js`, `src/core/hooks.ts`
Verification: `test/lint-rules.test.ts`, `src/core/hooks.test.ts`

## UIC-HOOKS-4 - Spec ownership

### UIC-HOOKS-4.1 - Markup matches the spec

Each component's spec shall list every hook the component renders in its `## Hooks` table ([README.md](README.md#file-format)). Component tests assert their rendered markup with `expectHooksMatchSpec`, which fails on a hook class no spec declares, on a data attribute or `--ui-*` property not declared by a spec that owns the element's classes, on a value outside the declared list, and on a missing root or required slot. The spec hook tables are parsed once per test run, not once per test file.

Implementation: `test/hooks.ts`, `test/hook-table.ts`, `test/global-setup.ts`
Verification: `test/hooks.test.tsx`
