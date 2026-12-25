# ui-components

Unstyled, accessible React components that expose documented styling hooks for a host stylesheet.

- **Unstyled components.** Components load no CSS and require no CSS variables. Every component renders hook classes (`ui-<component>`, `ui-<component>__<slot>`) and data attributes (`data-variant`, `data-size`, `data-disabled`, …), with documented custom properties for measured values. The host page loads a stylesheet that styles those hooks. The standalone labs include their own reference stylesheets.
- **Accessible behaviour** comes from [React Aria Components](https://react-spectrum.adobe.com/react-aria/components.html).
- **Generic API.** Neutral names and props (`Button`, `variant`, `size`). Built-in glyphs are [Heroicons](https://heroicons.com) outline icons carried in the library (MIT, no icon dependency) and can be replaced per glyph with any SVG component.
- **Static labs.** Every component has a lab page under `labs/` that shows its full variant, size and state matrix with a stylesheet picker. The built labs ship as a separate release archive so a host can serve them.

The library is in `0.x` development; `v0.1.0` is its first release. APIs and styling hooks are experimental until `1.0.0`; development changes are described in changesets without migration notices or deprecation periods. See [versioning](CONTRIBUTING.md#versioning).

## Install

Each release is a `v<version>` tag in this repository, on a commit that holds the built package (`dist/` and the reference stylesheet) and no `prepare` script, so installing it installs no development dependencies and builds nothing. Install the public repository directly at the release tag:

```sh
npm install --save-exact "git+https://github.com/FlamboyantEngineer/ui-components.git#v0.1.0"
```

The lockfile records the tag's commit. The tarball is also attached to the tag's GitHub Release.

To try unreleased work, install a branch or commit the same way, for example `#dev`. The branch holds no build output, so npm installs the development dependencies in its clone and runs the `prepare` script, which builds the entry points, their declarations and the reference stylesheet. Runnable labs are a separate download: extract `ui-components-labs-<version>.tgz` and serve its `labs/` directory with a static HTTP server. The lockfile records the branch's commit, and `npm ci` prepares that commit again. `npm run check:git-install -- "<dependency>"` checks such an install from a clean consumer.

The package ships the neutral reference stylesheet at `labs/build/reference.css` (also `@flamboyantengineer/ui-components/reference.css`): one self-contained file a host can copy into its assets or import, built when npm prepares the package. A bare `import '@flamboyantengineer/ui-components/reference.css';` opts into these styles and survives production tree shaking without consumer overrides; unused JavaScript exports remain removable. It sits in the `ui-reference` cascade layer, so the host's own unlayered rules override it without a specificity fight, and it supports Chrome and Edge 117, Firefox 121 and Safari 17 or later (the package's `browserslist`). It styles components only; to also take its document base (type, text color, canvas and color scheme on the page), set `data-reference-document` on the root element, and `data-theme="dark"` there for the dark theme. Its type is Geist, with Geist Mono for code. The reference stylesheet loads no fonts by itself; the system stacks stand in unless you serve those families.

The same cascade rule lets a CSS reset win over every component: unlayered `* { padding: 0 }` empties buttons and menus, and `button { color: inherit }` grays a primary button's label. Put a reset, and any style for bare elements, in a layer declared before `ui-reference`:

```css
@layer reset, ui-reference;
@import url('./reset.css') layer(reset);
@import url('@flamboyantengineer/ui-components/reference.css');
```

To include the default fonts in your application's build, opt in separately:

```ts
import '@flamboyantengineer/ui-components/reference.css';
import '@flamboyantengineer/ui-components/fonts.css';
```

The optional stylesheet declares self-hosted Geist and Geist Mono variable faces (weights 100-900, normal and italic, all upstream Unicode subsets) with `font-display: swap`. Your CSS bundler copies the relative WOFF2 assets; no font CDN, extra font package, component prop or runtime font loader is needed. The font files and both upstream licenses ship in the library tarball, but component JavaScript and `reference.css` neither import nor request them. Browsers request only faces/subsets used by the page. For a plain static host, copy `labs/build/fonts.css` together with `labs/build/vendor/fonts/`, preserving their relative layout, and link the copied stylesheet. You can instead serve your own fonts or keep the fallback stacks. Loading the font sheet only declares the faces; your stylesheet still chooses which elements use them.

`react` and `react-dom` 19.2 or later are peer dependencies. Five entry points also need the optional rich-text peers (`@handlewithcare/react-prosemirror`, `react-reconciler` and the `prosemirror-*` packages listed in `package.json`): `@flamboyantengineer/ui-components/rich-text-editor`, `/rich-text-editor/kit`, `/message-composer/rich`, `/chat` and `/comment-composer/rich` (comment mentions). A host that imports none of them installs none of the peers. `prosemirror-view` is pinned to an exact version because `@handlewithcare/react-prosemirror` requires exactly that version; install the version `package.json` names.

See [Editor integration](docs/EDITOR-INTEGRATION.md) for a strict dependency set, shared provider requirements and supported query, collection, identity and counted-filter compositions.

## Use

Prefer a component's own entry point for unbundled server code. Native ESM loads the modules re-exported by the package root, even when you import a single component. The root also works, and our production webpack checks measure the same compressed size for a Button imported either way.

```tsx
import { Button } from '@flamboyantengineer/ui-components/button';
import { PlusGlyph } from '@flamboyantengineer/ui-components/core';

<Button startIcon={PlusGlyph}>Add item</Button>;
```

Icons accept imported components or rendered elements. Built-in glyph components honor `UiProvider` overrides; icons from other libraries can be passed directly.

Related controls share a component family. Import focused chat modules from `/chat/activity`, `/chat/controller`, `/chat/list`, `/chat/message-actions`, `/chat/model-picker`, `/chat/parts`, `/chat/question`, `/chat/sources` and `/chat/tool-call`. These modules do not require the rich editor peers; the full `/chat` component does. `/chat-transcript` and `/message-composer` remain independently usable. File previews and upload feedback use `Attachment` and `AttachmentList` from `/attachment`; arbitrary press or hover previews use `PreviewTrigger` from `/hover-card`.

Build an assistant thread with `/message-scroller`, `/message`, `/bubble`, and a plain prompt with `/input-group` and `/message-composer`. See the working example in [Chat integration](docs/CHAT-INTEGRATION.md#composable-assistant-thread).

Other focused family entries are `/button/group`, `/chart/sparkline`, `/text-diff/inline`, `/scroll-region/overview` and `/select-field/composed`; each loads well under half of its folder's entry ([UIC-PRIMITIVES-2.4](specs/PRIMITIVES.md)). The button group entry includes the group, separator and text parts. The sparkline entry loads its small SVG renderer independently of the chart engine; scroll overview accepts an external `scrollRef` and keeps its draggable thumb. Utilities and shared hooks (`useElementSize`, `useResizeObserver`, `copyText`, `formatBytes`, the storage codecs and the rest) come from `/utils`.

For numeric captures and elapsed events, import `LinkedLineChart` and `EventChart` from `/chart`. The [chart integration guide](docs/CHART-INTEGRATION.md) shows how to supply samples, error bands, units and host-controlled measurements.

Then style the hooks in the host stylesheet:

```css
.ui-button[data-variant='primary'] {
  background: #1d4ed8;
  color: white;
}
.ui-button[data-pressed] {
  transform: translateY(1px);
}
```

The styling contract is [specs/HOOK-CONTRACT.md](specs/HOOK-CONTRACT.md). Each component's spec under [specs/](specs/) lists its hooks in a `## Hooks` table.

[Component integration examples](docs/COMPONENT-INTEGRATIONS.md) cover responsive panes and tabs, row actions and refresh, chat overlays and queue operations, image updates, and drawing surfaces.

### Server components

Interactive modules start with `'use client'`, so a React Server Components framework (such as the Next.js app router) can import any entry point from a server page. Render components there with serializable props, and call server-safe utilities such as `sanitizeHtml`, `parseMarkdown` or `formatMetaLine` on the server. Event handlers, render functions and hooks belong in the host's own client module:

```tsx
// app/page.tsx, a server component
import { Badge } from '@flamboyantengineer/ui-components/badge';
import { Button } from '@flamboyantengineer/ui-components/button';
import { UiProvider } from '@flamboyantengineer/ui-components/core';
import { formatMetaLine } from '@flamboyantengineer/ui-components/meta-line';

export default function Page() {
  return (
    <UiProvider locale="en-US">
      <p>{formatMetaLine(['Draft', 3, 'shared'])}</p>
      <Badge>New</Badge>
      <Button type="submit">Save</Button>
    </UiProvider>
  );
}
```

```tsx
// app/save-button.tsx
'use client';
import { Button } from '@flamboyantengineer/ui-components/button';

export function SaveButton({ onSaved }: { onSaved: () => void }) {
  return <Button onPress={onSaved}>Save</Button>;
}
```

The boundaries are specified in [specs/SERVER-COMPONENTS.md](specs/SERVER-COMPONENTS.md).

### Provider

Components work without any setup. `UiProvider` replaces the defaults when a host needs to ([specs/PROVIDER.md](specs/PROVIDER.md)):

```tsx
'use client';
import { useState, type ReactNode } from 'react';
import {
  UiProvider,
  createSafeStorage,
  type UiLinkRenderer,
} from '@flamboyantengineer/ui-components/core';
import { fr } from '@flamboyantengineer/ui-components/locales';
import { BoltIcon } from './icons';
import { router, RouterLink } from './router';

const renderLink: UiLinkRenderer = (props) => <RouterLink to={props.href} {...props} />;

function getStorage() {
  if (typeof window === 'undefined') return undefined;
  try {
    return createSafeStorage(window.localStorage);
  } catch {
    return undefined;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [storage] = useState(getStorage);
  return (
    <UiProvider
      glyphs={{ close: BoltIcon }}
      translation={fr}
      messages={{ close: 'Fermer la fenêtre' }}
      locale="fr-FR"
      renderLink={renderLink}
      navigate={router.navigate}
      storage={storage}
    >
      {children}
    </UiProvider>
  );
}
```

Keep services stable across renders. The lazy initializer guards the read of `window.localStorage` itself, which can throw in a restricted frame before `createSafeStorage` can wrap the adapter. With `storage` undefined, the provider inherits the outer adapter or uses in-memory storage.

### Languages

All built-in text comes from a language file: a flat JSON object of [ICU MessageFormat](https://unicode-org.github.io/icu/userguide/format_parse/messages/) messages, one per key. The package ships `en` (the default), `fr`, `es` and `ja` from `@flamboyantengineer/ui-components/locales`, and as JSON from `@flamboyantengineer/ui-components/locales/<language>.json` for translation tools. Pass a shipped file as `translation`, or your own with its language as `defineTranslation('ru', messages)`: the language travels with the messages and picks plural forms and list words, while `locale` formats the numbers, so English text stays correct English in any reader's locale. `messages` replaces single keys in the translation's language. Changing `translation`, `messages` and `locale` switches every component below on the fly, as a language menu does. A host formats its own messages with the same rules through `useFormatMessage()` or `formatMessage()`:

```tsx
const format = useFormatMessage();
format('{count, plural, one {# guest} other {# guests}}: {names}', { count: 3, names });
// 3 guests: Ana, Ben, and Chloé
```

These four languages are the ones the library supports. React Aria, which the components build on, carries its own strings (such as date segment and color channel names) for about 34 locales, and a bundler keeps all of them, about 150 KB minified in a bundle with tables or date fields. Keep React Aria's strings for the library's languages and any the host adds with [`@react-aria/optimize-locales-plugin`](https://www.npmjs.com/package/@react-aria/optimize-locales-plugin) (webpack, Vite and Rollup; Parcel has `@react-aria/parcel-resolver-optimize-locales`). Keep English: React Aria falls back to it for a locale whose strings were removed.

```js
// webpack.config.js
import optimizeLocales from '@react-aria/optimize-locales-plugin';

export default {
  plugins: [optimizeLocales.webpack({ locales: ['en', 'es', 'fr', 'ja'] })],
};
```

### Field menus

Fields keep the browser's editing commands by default. Wrap a field or a group in `FieldMenus` to offer Clear and Reset on right-click, long press or Shift+F10. The nearest wrapper supplies `menu`, `menuIcons` and `onMenuAction` to the fields inside it. With `showHelpButton={false}`, help appears inline when a field menu is unavailable.

```tsx
'use client';

import { FieldMenus } from '@flamboyantengineer/ui-components/field/menus';
import { TextField } from '@flamboyantengineer/ui-components/text-field';

export function Search({ showHistory }: { showHistory: () => void }) {
  return (
    <FieldMenus
      menu={['clear', 'reset', { id: 'history', label: 'Recent searches' }]}
      onMenuAction={(key) => {
        if (key === 'history') showHistory();
      }}
    >
      <TextField label="Search" />
    </FieldMenus>
  );
}
```

Use built-in strings for actions that change a field's value. A custom item with `id: 'clear'` reports that key and leaves the value alone. The `help` id still opens the field's help. The [field menu spec](specs/FIELD.md#uic-field-6---field-menu) covers custom actions, icons and focus.

### Locked groups

Lock a group of controls with `Fieldset isDisabled`, or a [Property Panel](specs/PROPERTY-PANEL.md)'s `isDisabled` or `isReadOnly`. The native `<fieldset disabled>` is not supported around library controls: they cannot see it, so the parts that are not native inputs still take edits ([UIC-FIELD-10.2](specs/FIELD.md#uic-field-102---shared-disabled-state)).

### External form controllers

Fields can be owned by a form controller such as React Hook Form instead of a library `Form`: they take values through `value` and `onChange`, report leaving through `onLeave`, focus through `controlRef` and show the controller's errors through `errorMessage`. [docs/FORM-CONTROLLERS.md](docs/FORM-CONTROLLERS.md) has the recipe and says which layer owns validation, dirty state and the submit; the library itself depends on no controller.

### Testing helpers

`@flamboyantengineer/ui-components/testing` drives the components from a host's tests the way a reader does ([specs/TESTING.md](specs/TESTING.md)). The helpers work with any test runner; they need the optional peers `@testing-library/dom` and `@testing-library/user-event`.

```tsx
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import {
  chooseMenuItem,
  chooseOption,
  getFieldError,
  getTableCell,
  typeDate,
} from '@flamboyantengineer/ui-components/testing';

const user = userEvent.setup();
await chooseOption(user, screen.getByRole('button', { name: /Fruit$/ }), 'Pear');
await typeDate(user, screen.getByRole('group', { name: 'Due' }), '2026-05-14');
await chooseMenuItem(user, screen.getByRole('button', { name: 'Actions' }), 'Delete');
expect(getTableCell(screen.getByRole('grid'), 'Apple', 'Color')).toHaveTextContent('Red');
expect(getFieldError(screen.getByRole('textbox', { name: 'Name' }))).toBeNull();
```

| Helper                                                | Does                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `chooseOption(user, field, option)`                   | Opens a `SelectField` or `Combobox` list from its button and picks an option. |
| `chooseComboboxOption(user, input, { text, option })` | Types into a combobox and picks a suggestion.                                 |
| `openMenu(user, trigger)`                             | Opens a menu and returns it.                                                  |
| `chooseMenuItem(user, trigger, name)`                 | Opens a menu and presses an item.                                             |
| `typeDate(user, field, isoDate)`                      | Types an ISO date into a date field's segments.                               |
| `toggleTreeItem(user, tree, name)`                    | Expands or collapses a tree row.                                              |
| `getTableCell(table, rowName, columnName)`            | Finds a cell by row and column names.                                         |
| `dismissOverlay(user, overlay?)`                      | Presses Escape and waits for the overlay to close.                            |
| `getHookElement(root, component, slot?)`              | Finds the element carrying `ui-<component>` or `ui-<component>__<slot>`.      |
| `getFieldError(field)`, `getFieldDescription(field)`  | Read the error and description a field's control announces.                   |
| `createMemoryStorage(initial?)`                       | A `UiStorage` for `UiProvider` that a test can read.                          |

## Labs

```sh
npm run labs         # install and build what is out of date, then serve labs/ at http://127.0.0.1:4173/
npm run build:labs   # bundle labs/src/*.lab.tsx into labs/build/
```

`npm run labs` runs `npm ci` when `package-lock.json` changed since the last install and `npm run build:labs` when a lab source changed since the last build. `npm run labs -- --dry-run` lists those steps without running them; `node bin/serve-labs.mjs` serves `labs/` as it is. Both, and the browser tests, use port 4173 (`LABS_PORT` in `scripts/lib/labs.mjs`); set the `LABS_PORT` environment variable to use another. When the port is taken, the server moves to the next free one and prints it. Libraries built on this one run the same server as `ui-components-labs --dir labs --port <port>` once the package is installed.

Labs are static HTML files; any static file server works. In a lab, the toolbar's stylesheet picker switches between no styles, the neutral reference sheet (`labs/build/reference.css`, bundled from the partials in `labs/reference.css`) and any stylesheet URL, and writes a theme value to a root data attribute (`data-theme` by default, excluding the reserved `data-lab-*` attributes). `?stylesheet=`, `?theme=` and `?themeAttribute=` preselect them, so a host can open a lab with its own stylesheet and theme:

```text
labs/provider.html?stylesheet=/assets/app.css&theme=dark
```

The package ships no labs except the reference stylesheet; the built labs are the separate `ui-components-labs-<version>.tgz` release archive ([specs/LABS.md](specs/LABS.md)).

## Develop

Node.js 22 is required.

```sh
npm ci
npm run check       # lint, format, types, references, specs, labs, structure, client boundaries, builds, unit tests, public types, package, labs archive
npm run test:labs   # Playwright against the built labs
npm run cleanup     # return to dev, delete working branches and remove test output
```

Run `./cleanup` on Unix or `cleanup.cmd` on Windows for the same cleanup, including
from another working directory. It switches to local `dev` tracking `origin/dev`
(creating `dev` if needed), preserves local `dev` commits and deletes every other
local branch, including branches with unmerged commits. It uses the existing
`origin/dev` reference without fetching and stops if Git cannot safely switch.
Cleanup then removes `coverage/`, `test-results/`,
`playwright-report/`, `blob-report/`, `node_modules/.cache/` and `node_modules/.vite/`.
It keeps installed dependencies and built package and lab output.

### Shared tooling

The reference, spec and structure checks, the ESLint base and the Prettier options ship in `tooling/` for the libraries built on this one, which run them from their own checkout once the package is installed ([specs/TOOLING.md](specs/TOOLING.md)):

```sh
ui-components-tooling check-references   # also check-specs, check-structure, check-exports; settings in tooling.config.mjs
```

```js
// eslint.config.js
import { createBaseConfig } from '@flamboyantengineer/ui-components/tooling/eslint';
```

`.prettierrc.json` holds the string `"@flamboyantengineer/ui-components/tooling/prettier"`.

[CONTRIBUTING.md](CONTRIBUTING.md) covers branches, versioning and the source rules.
