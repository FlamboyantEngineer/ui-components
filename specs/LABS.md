# Labs

Every component has a static lab page that renders its full variant, size and state matrix. Labs are debugging and review pages, not package API, and hosts may serve them from a separate release archive.

## UIC-LABS-1 - Pages

### UIC-LABS-1.1 - Static files

Each lab shall be a static file `labs/<name>.html` that loads a prebuilt bundle from `labs/build/<name>.js`. `npm run build:labs` builds every bundle, and the labs need nothing beyond a static file server (`npm run labs` is one). `labs/index.html` lists every lab with its description, in tiers from the simplest up: Foundations (setup and layout), Primitives grouped by type, Fields built on the field base, Assemblies of primitives and fields for one job, and Widgets that run a whole task on their own surface. Each tier lists its groups in order and each group its labs by title; every lab page names its tier and group (`lab-tier`, `lab-group`), and `npm run check:labs` rejects a tier or group the index does not list. The supplied server shall reject malformed URL paths with 400, reject paths outside the lab directory (including symbolic links that resolve outside it) with 403 and return 404 for missing files, while continuing to serve subsequent requests. It shall serve each file type with its own content type (extensionless files as plain text) and answer a file of an unknown type with 500 rather than a guessed type. The server, `npm run labs` and the browser tests listen on one address, `127.0.0.1` at port 4173 or the `LABS_PORT` environment variable. When another process holds that port, the server moves on to the next free one (trying up to 20) and says which port it took and that the asked one was in use; with `--strict-port`, which the browser tests pass since they address the configured port, it exits with status 1 and names the busy port instead.

Every page shall declare an embedded icon so browsers do not request a missing `favicon.ico` while opening the standalone labs. A scaffolded lab preserves its title in its JSX and index, including quotation marks. The server answers HEAD with the file’s GET headers and opens a content stream only for a request that needs the body.

Implementation: `scripts/build-labs.mjs`, `bin/serve-labs.mjs`, `bin/lab-server.mjs`, `scripts/lib/labs.mjs`, `scripts/new-lab.mjs`, `scripts/check-labs.mjs`, `playwright.config.ts`
Verification: `e2e/lab-harness.spec.ts`, `test/serve-labs.test.ts`, `test/lab-scaffold.test.ts`

### UIC-LABS-1.2 - Standalone release archive

`npm run pack:labs`, after `npm run build:labs`, shall create `ui-components-labs-<version>.tgz` containing the lab pages, `labs/reference.css` and the built bundles, including the PDF engine, its worker, its upstream license, the Geist and Geist Mono font files the lab pages declare with their license, and both sample documents, so a host can serve them without building this repository or fetching lab dependencies from another server. Archive checks shall reject missing build outputs, verify the engine and worker byte for byte against the installed `pdfjs-dist` dependency and reject modified copies. Lab entry bundles, core stylesheets and copied runtime assets must be nonempty. A shared chunk may be empty. The archive omits the inventory used by the local build and packaging scripts. The library package shall exclude labs and their assets, except the built reference stylesheet (UIC-LABS-1.6) and opt-in font bundle (UIC-LABS-1.9); the release attaches the library tarball and standalone lab archive, which the release workflow (`.github/workflows/release.yml`) packs and attaches when the tag is pushed. The scripts write and read archives in Node (`tooling/lib/tar.mjs`) and run npm through one helper (`tooling/lib/npm.mjs`), so packing and checking need no `tar` binary and work on Windows as on POSIX systems.

Implementation: `package.json`, `scripts/pack-labs.mjs`, `scripts/check-package.mjs`, `tooling/check-references.mjs`, `tooling.config.mjs`, `tooling/lib/tar.mjs`, `tooling/lib/npm.mjs`, `.github/workflows/release.yml`
Verification: `test/package.test.ts`, `test/check-references.test.ts`, `test/script-lib.test.ts`, `test/start-labs.test.ts`

### UIC-LABS-1.3 - Local start

`npm run labs` shall bring a checkout's labs up to date before serving them with the supplied server, passing its server options through: it runs `npm ci` when the dependencies are missing or `package-lock.json` changed since the last install, and `npm run build:labs` after an install, when the labs are not built, or when a lab source (the library and lab sources, the reference partials, the samples, the installed dependencies, the package and TypeScript configuration and the labs build scripts, including locale selection) changed, was added or was removed since the last build. The full build records its emitted bundles, shared chunks, stylesheets and copied assets. A missing inventory or any missing output needs a rebuild. It leaves a `node_modules` linked from another checkout alone. `--dry-run` prints the steps it would run, or that the labs are up to date, without running them or serving.

Implementation: `scripts/start-labs.mjs`, `scripts/build-labs.mjs`, `package.json`
Verification: `test/start-labs.test.ts`

### UIC-LABS-1.4 - Prepared from a Git branch

Installing a branch or commit shall run `prepare` (`scripts/prepare.mjs`), which runs `npm run build:package` to compile the library entry points and declarations and bundle the reference stylesheet (UIC-LABS-1.6). It shall not build or install the labs themselves. The script builds only when npm prepares or packs the package (npm then names the directory in `npm_package_resolved`), so `npm ci` in a checkout builds nothing, and packing with `--ignore-scripts` packs the tree as built: `npm run check:package`, `npm run check:server-components` and `npm run release` build once and never pack a tree that a check running beside them reads. A release tag (`npm run release`, from `main` matching `origin/main`, with no changed or untracked files, since the build compiles every source file present; ignored build output is allowed) is a commit that adds every exported build output, `dist/`, the reference stylesheet and optional font bundle, with a manifest that has no `prepare` script, so installing a tag installs no development dependencies and builds nothing; the library tarball attached to the release is packed from that tree, after `npm run check:package -- --dir <tree>` passes on the tree itself, so a failed check or pack leaves the version untagged. `npm run check:git-install` verifies a clean consumer through `npm install` and `npm ci`, checks rendering, public declarations, the installed reference and shadcn/ui stylesheets and the opt-in font bundle, and rejects any other installed lab file. Hosted CI runs it whenever a change reaches installation: the manifest, lockfile, Node version, TypeScript build setup, an entry point (including nested component indexes and focused entry files), the reference or shadcn/ui stylesheet or a script the install runs (`prepare`, `clean`, `copy-locales`, `build-labs` and the `scripts/lib`, `tooling/` and `bin/` helpers they import, and the shipped tooling and server commands).

Implementation: `package.json`, `scripts/prepare.mjs`, `scripts/build-labs.mjs`, `scripts/check-git-install.mjs`, `scripts/check-package.mjs`, `scripts/check-server-components.mjs`, `scripts/release.mjs`, `.github/workflows/ci.yml`
Verification: `test/package.test.ts`, `test/release.test.ts`

### UIC-LABS-1.5 - Usable source maps

The installed package shall ship the JavaScript source maps and declaration maps the build emits together with the TypeScript sources they point at (`src/`, without tests), so a debugger shows the original code and an editor's go to definition opens it. `npm run check:package` checks that every built JavaScript and declaration file links to a map in the tarball. It resolves each map's sources and fails unless each is a packed file or its text is embedded in the map.

Implementation: `package.json`, `tsconfig.build.json`, `scripts/check-package.mjs`
Verification: `test/package.test.ts`, `test/packed-package.test.ts`

### UIC-LABS-1.6 - Packaged reference stylesheet

The installed package shall ship the reference stylesheet at `labs/build/reference.css`, also exported as `@flamboyantengineer/ui-components/reference.css`, so a host copies or imports the current reference styles without building the labs or fetching a separate file. A bare `import '@flamboyantengineer/ui-components/reference.css';` shall retain the stylesheet through production tree shaking without consumer side-effect overrides. `npm run build:package` (which `prepare` runs) bundles it with `node scripts/build-labs.mjs --reference`, which builds that stylesheet and the optional font bundle (UIC-LABS-1.9), leaving other lab bundles in place. The file shall be self-contained: no `@import` and no `url()` other than a data URL or a fragment, so it can be copied into a host's assets and served alone. `npm run check:package` and `npm run check:git-install` check that it is present, carries current rules (such as the compact `Field` and `Card` densities) and loads nothing. The package check verifies each top-level block. Every rule of the file sits in the `ui-reference` cascade layer, so a host's own unlayered rules win over it whatever their specificity. The supported browsers are Chrome and Edge 117, Firefox 121 and Safari 17 (macOS and iOS) or later: `BROWSER_FLOOR` in `scripts/lib/reference-stylesheet.mjs` gives esbuild that floor as its target, so the build lowers or prefixes what a floor browser lacks, and `package.json` states the same floor as its `browserslist`. The sheet uses only selectors and values every floor browser supports, since an unsupported one drops its whole selector list or declaration: right to left rules select a `[dir='rtl']` ancestor rather than `:dir(rtl)`, which Chrome and Edge gained in 120. `scrollbar-gutter` is the one enhancement a floor browser may lack; without it a scrollbar that appears shifts the content.

Implementation: `package.json`, `scripts/build-labs.mjs`, `scripts/lib/reference-stylesheet.mjs`, `scripts/check-package.mjs`, `scripts/check-git-install.mjs`
Verification: `test/package.test.ts`, `test/package-bundle.test.ts`

### UIC-LABS-1.7 - Browser suite in hosted CI

Each hosted CI browser job shall build the labs itself, which takes seconds, so no job waits for another. The Chromium project runs in six shards of about equal running time: `node scripts/lab-shards.mjs plan` gives every test its file's seconds per test from `scripts/lab-durations.json` (the median file's for a file it has no time for), deals the tests out slowest first, each to the shard with the least time so far, writes the chosen shard as a `--test-list` file and fails unless that list selects exactly the tests it names, so every test runs in exactly one shard. `gh run view <run> --log | node scripts/lab-shards.mjs record` rewrites the durations from the list reporter's lines of one run's shards. The WebKit projects and the Firefox project share one job. Each job installs only its own browsers, restored from a cache keyed by the Playwright version, and their system packages, which it installs from `.deb` files saved under a key that also names the runner image, and downloads only when that key is new. No run records traces, since CI keeps no files from a run; a failing test is rerun locally with `--trace=on`.

Implementation: `.github/workflows/ci.yml`, `.github/actions/playwright/action.yml`, `playwright.config.ts`, `scripts/lab-shards.mjs`, `scripts/lib/lab-shards.mjs`, `scripts/lab-durations.json`
Verification: `test/package.test.ts`, `test/lab-shards.test.ts`

### UIC-LABS-1.8 - Consumer bundle budgets

`npm run check:bundle-size` shall install the packed package into a scratch consumer and bundle a representative matrix under production webpack, keeping React and its runtime external in every consumer: `Button` as a root named import and from its component entry, the same with the explicit `reference.css` import, `TextField`, `Table`, `Markdown`, `RichTextEditor`, `PdfViewer` with `pdfjs-dist` loaded as a lazy chunk, and `MathPreview`. It shall measure each consumer's initial code raw and gzipped, compare it with the reviewed baseline in `scripts/bundle-budgets.json`, and fail any consumer that grew by more than the file's allowance (the larger of 5% and 2 KB), printing the consumer's largest modules grouped by library area or dependency package. The `Button`, `TextField`, `Table` and `Markdown` consumers shall bundle no rich-text, PDF or math code and no language file other than English, eagerly or as a chunk, while the styled consumer keeps the reference rules; the feature consumers shall hold their feature's dependency, so a broken measurement fails. `--update` rewrites the baselines and `--report <file>` writes the sizes and attribution as JSON. `npm run check` runs it after the build, so hosted CI checks every pull request.

Implementation: `scripts/check-bundle-size.mjs`, `scripts/bundle-budgets.json`, `scripts/lib/bundle-budgets.mjs`, `scripts/lib/consumer-bundle.mjs`, `scripts/check.mjs`
Verification: `test/bundle-budgets.test.ts`, `test/package-bundle.test.ts`

### UIC-LABS-1.9 - Optional default font bundle

The package shall export `@flamboyantengineer/ui-components/fonts.css` at `labs/build/fonts.css`, declaring Geist and Geist Mono variable faces with their upstream normal and italic styles, weights, Unicode subsets and swap display policy. Both font families' WOFF2 assets and upstream licenses shall ship at `labs/build/vendor/fonts/`. Every URL is relative to the font sheet, for local serving or copying by a CSS bundler. Loading this sheet declares faces but selects no element styles. Component JavaScript and `reference.css` shall not load it or request font assets; only an explicit font-sheet import opts a consumer in, surviving production tree shaking. The tarball contains font assets even when a consumer does not opt in; browsers request only used faces/subsets.

Package preparation, full lab builds and release tags shall include the font bundle. A build with `--outdir` shall write its font sheet, assets and licenses into that destination, leaving the package’s font bundle and the default build inventory untouched. The labs load the same stylesheet rather than duplicate font declarations. Package, Git-install and standalone archive checks verify declarations, binaries and both licenses against the installed upstream dependencies, rejecting missing or modified files. Font packages remain development dependencies, with no font loader in the library runtime.

Implementation: `package.json`, `.gitattributes`, `scripts/lib/fonts.mjs`, `scripts/build-labs.mjs`, `scripts/check-package.mjs`, `scripts/check-git-install.mjs`, `scripts/pack-labs.mjs`, `scripts/release.mjs`, `scripts/start-labs.mjs`, `labs/src/chrome/page-style.ts`, `scripts/lib/consumer-bundle.mjs`
Verification: `test/fonts.test.ts`, `test/package.test.ts`, `test/package-bundle.test.ts`, `test/release.test.ts`, `test/start-labs.test.ts`, `e2e/fonts.spec.ts`, `e2e/lab-harness.spec.ts`

### UIC-LABS-1.10 - React Aria strings for the library's languages

React Aria carries its own strings (such as date segment and color channel names) for about 34 locales, and a bundler keeps all of them unless the host's build drops the rest. The library supports the languages it ships a language file for (`src/core/locales`: English, Spanish, French and Japanese); the README tells hosts to keep React Aria's strings for those and their own with `@react-aria/optimize-locales-plugin`, and a removed locale falls back to English in React Aria. The consumer bundles of UIC-LABS-1.8 apply that plugin with the library's languages, as a host following the README does, and fail any consumer that still holds React Aria's strings for another language. The lab build keeps React Aria's strings for the library's languages plus Arabic, German, Hebrew and Swedish, which the labs show formatting and direction in, through an esbuild plugin of its own (`optimizeLocalesForEsbuild`) that replaces each other locale's strings module with an empty one.

Implementation: `scripts/lib/react-aria-locales.mjs`, `scripts/build-labs.mjs`, `scripts/lib/consumer-bundle.mjs`, `scripts/check-bundle-size.mjs`, `README.md`
Verification: `test/react-aria-locales.test.ts`

### UIC-LABS-1.11 - Packaged shadcn/ui stylesheet

The installed package shall ship a second complete stylesheet at `labs/build/shadcn.css`, exported as `@flamboyantengineer/ui-components/shadcn.css`, that a host loads instead of `reference.css` on the same hooks ([UIC-LABS-3.11](#uic-labs-311---shadcnui-stylesheet)). It is built beside the reference stylesheet by `node scripts/build-labs.mjs --reference` and is self-contained in the same way: no `@import` and no `url()` other than a data URL or a fragment, no lab page rules, and the browser floor of UIC-LABS-1.6. It opens by ordering its three cascade layers, `ui-shadcn-tokens`, `ui-reference` and `ui-shadcn`, and every rule sits in one of them, so a host's own unlayered rules and token block win over all of it. `npm run check:package` and `npm run check:git-install` check that it is present, resolves through its export, carries the reference partials, the bridge and the component partials, keeps that layer order and loads nothing. The standalone lab archive carries it with its sources.

Implementation: `package.json`, `scripts/build-labs.mjs`, `scripts/lib/reference-stylesheet.mjs`, `scripts/check-package.mjs`, `scripts/check-git-install.mjs`, `scripts/pack-labs.mjs`, `scripts/release.mjs`
Verification: `test/shadcn-stylesheet.test.ts`, `test/package.test.ts`

### UIC-LABS-1.12 - Reused work in hosted CI

Every hosted CI job that installs dependencies shall restore `node_modules` whole from a cache keyed by the runner, `.nvmrc` and `package-lock.json`, and run `npm ci` only when that cache misses. The incremental type check and Prettier caches under `node_modules/.cache`, which hold content hashes, roll forward from the newest earlier entry of the same job. Lint, the longest gate, runs in its own job beside the other gates and the unit test shards, and the required `check` passes only when all of them passed. A push to `dev` or `main` whose tree is the tree of a merged pull request's head whose run of the workflow passed reuses that result: the `reuse` job names that run, every other job is skipped and `check` passes. The strict branch rule makes a head hold its base before it merges, so that run tested this tree; any other push, and every pull request, runs every job.

Implementation: `.github/workflows/ci.yml`, `.github/actions/setup/action.yml`
Verification: `test/package.test.ts`

### UIC-LABS-1.13 - Installed commit

A package that npm prepares from Git shall name the commit it was built from in its installed `package.json` as `gitHead`, as npm does for a published package, so a host's tooling can tell which commit a Git-dependency install holds: `prepare` writes the 40-character commit of the prepared tree after the build: the commit checked out in the package folder when that folder is the top of its own Git work tree, else the commit after `#` in the resolved dependency (`npm_package_resolved`), as for a GitHub dependency npm fetches as a tarball without `.git`; a package folder inside another repository never takes that repository's commit, and `postpack` takes it back out, so packing a checkout leaves its `package.json` unchanged. A tree with neither gets no `gitHead`. `npm run check:git-install` checks that both installs carry the installed commit.

Implementation: `scripts/prepare.mjs`, `scripts/postpack.mjs`, `scripts/lib/git-head.mjs`, `scripts/check-git-install.mjs`
Verification: `test/git-head.test.ts`

## UIC-LABS-2 - Chrome

### UIC-LABS-2.1 - Stylesheet picker

Every lab and the index shall show a toolbar with a stylesheet picker offering Unstyled, Reference (`labs/build/reference.css`), shadcn/ui (`labs/build/shadcn.css`, [UIC-LABS-3.11](#uic-labs-311---shadcnui-stylesheet)) and Custom URL. The toolbar sticks to the top of the page above the lab's content and below every overlay layer (its z-index is one less than the backdrop layer's), so a full-screen modal, drawer, menu or tooltip covers it and its controls stay reachable. The chosen stylesheet applies to the lab content immediately. The root element reports the current stylesheet's loading state in `data-lab-stylesheet-state` (`none`, `loading`, `loaded`, `error`); events from a replaced or removed stylesheet shall not change it. An invalid stylesheet URL shall report `error` without interrupting the lab or preventing another choice.

Implementation: `src/labs/lab-bar.tsx`, `src/labs/lab-settings.ts`, `src/labs/mount-lab-bar.tsx`
Verification: `e2e/lab-harness.spec.ts`, `src/labs/lab-settings.test.ts`, `src/labs/lab-bar.test.tsx`

### UIC-LABS-2.2 - Theme

The toolbar shall offer a theme switch, a [segmented choice](SEGMENTED-CHOICE.md) of System (the default), Light, Dark and Custom, each with its icon (the `theme-system`, `theme-light`, `theme-dark` and `edit` glyphs), and the root-element data attribute the theme is written to (`data-theme` by default). Only `data-*` attributes outside the reserved `data-lab-*` namespace are allowed; an invalid attribute from the query string, storage or a direct settings call falls back to `data-theme`, so theme text never becomes an event handler or overwrites lab bookkeeping. System writes `light` or `dark` from the reader's color scheme and follows it when it changes; Light and Dark write `light` and `dark`, which the reference stylesheet draws; Custom writes a value typed in, nothing while it is empty, so a host stylesheet's own theme switch can be exercised. The toolbar draws itself in the color scheme a light or dark theme sets.

Implementation: `src/labs/lab-bar.tsx`, `src/labs/lab-settings.ts`, `src/labs/mount-lab-bar.tsx`
Verification: `e2e/lab-harness.spec.ts`, `src/labs/lab-settings.test.ts`, `src/labs/lab-bar.test.tsx`

### UIC-LABS-2.3 - Query string and remembered choice

`?stylesheet=` (`none`, `reference`, `shadcn` or a URL), `?theme=` and `?themeAttribute=` shall preselect the settings. Otherwise the last choice made in the toolbar applies, remembered in `localStorage`; a browser that refuses storage falls back to the defaults (reference sheet, system theme). Changing a setting rewrites the query string, leaving out each setting at its default, and the index carries the current settings into every lab link, including after repeated toolbar changes.

Implementation: `src/labs/lab-settings.ts`, `src/labs/mount-lab-bar.tsx`, `labs/src/chrome/settings.ts`, `labs/src/chrome/mount.tsx`
Verification: `e2e/lab-harness.spec.ts`, `src/labs/lab-settings.test.ts`, `src/labs/lab-bar.test.tsx`

### UIC-LABS-2.4 - Isolated chrome

The toolbar shall render in a shadow root with its own styles, drawn in system colors, so neither the chosen stylesheet nor the lab content changes how it looks. Rendering it turns on the library's shadow root support for the page (`enableShadowRoots`, UIC-PORTAL), so its segmented choice presses and takes focus across the shadow boundary.

Implementation: `src/labs/mount-lab-bar.tsx`, `src/labs/lab-bar-styles.ts`
Verification: `e2e/lab-harness.spec.ts`, `src/labs/lab-bar.test.tsx`

### UIC-LABS-2.5 - Styled from the first paint

Every lab page and the index shall apply the stylesheet and theme from a classic script in the head (`labs/build/boot.js`), before the body is parsed: the stylesheet link holds the first paint (`blocking="render"`) and the lab content stays hidden while the stylesheet loads, so a page never paints unstyled first. The toolbar stays visible, so a slow stylesheet can still be changed.

Implementation: `labs/src/chrome/boot.ts`, `src/labs/lab-settings.ts`, `scripts/lib/labs.mjs`, `scripts/build-labs.mjs`
Verification: `e2e/lab-harness.spec.ts`, `src/labs/lab-settings.test.ts`, `src/labs/lab-bar.test.tsx`

## UIC-LABS-3 - Content

### UIC-LABS-3.1 - Reference stylesheet

`labs/reference.css` shall be a plain, neutral and readable stylesheet that styles only hook classes and data attributes, with a dark theme under `data-theme="dark"`. It styles every root and slot hook any spec declares. It imports `labs/reference/base.css` and one partial per spec (`labs/reference/<spec>.css`), and its import list is generated by `npm run new:lab -- --sync`. Every container it establishes is named after its component (`container: ui-<component> / inline-size`) and every container query names the container it reads, so no query resolves against an unrelated ancestor. Direction-sensitive decorations (rails, connector lines, corner buttons, markers) use logical properties, so a right-to-left page mirrors them. State emphasis (current, selected, changed, uncovered, duplicate and severity) is a tint, a text weight, a tinted border on every edge or a small marker, never a thick bar along one edge; one-edge marks are kept for structure: quotes, rails, drop insertion bars, the timeline's today line and underlines. The document base (the reference type, text color, canvas and color scheme on the root, light or dark) applies only under `data-reference-document` on the root element, which the labs set, so a host page with `data-theme="dark"` keeps its own color scheme while the dark tokens still style the components; the labs' own page layout (page padding and the state matrix grid) lives in the lab chrome (`labs/src/chrome/page-style.ts`), not in the stylesheet, and the package checks reject `#lab-*` and `[data-lab-*]` selectors in the shipped file. Marks drawn against a start or end edge (rails, drop bars, connectors, fades and slides) use logical properties or a `[dir='rtl']` flip, so a right to left page mirrors them.

The labs build shall flatten those partials into `labs/build/reference.css`, which the reference option loads in one stylesheet request. The source partials and their import index remain available for editing and inspection.

Implementation: `labs/reference.css`, `labs/reference/base.css`, `scripts/lib/labs.mjs`, `scripts/build-labs.mjs`, `tooling/check-specs.mjs`, `scripts/check-labs.mjs`, `scripts/check-reference-tokens.mjs`, `scripts/lib/reference-stylesheet.mjs`, `labs/src/chrome/page-style.ts`
Verification: `e2e/lab-harness.spec.ts`, `e2e/reference-rtl.spec.ts`, `test/reference-tokens.test.ts`, `test/package.test.ts`

### UIC-LABS-3.2 - State matrix

`StateMatrix` shall render every combination of a lab's axes in one table, the last axis as columns, with each cell uniquely addressable within its matrix as `data-lab-cell="axis=value …"` for browser tests and screenshot comparison. The table stays readable unstyled, and every lab renders without loading a stylesheet. Browser tests address sections and cells only through `e2e/fixtures.ts` (`matrix`, `matrixCell` and their selector forms) and read control heights through `controlHeight`, so a change to the address format or the control scale fails one file; a lint restriction keeps the literals out of other specs.

Implementation: `labs/src/chrome/state-matrix.tsx`, `e2e/fixtures.ts`, `eslint.config.js`
Verification: `e2e/lab-harness.spec.ts`, `e2e/accessibility.spec.ts`, `test/lint-rules.test.ts`

### UIC-LABS-3.3 - Browser fixture

The Playwright fixture `lab` shall open a lab with a given stylesheet and theme, wait until it has rendered, its stylesheet has loaded and the fonts its first layout uses have loaded, fail the test on any page or console error, and run axe on the lab content after finite running animations settle. Infinite animations such as spinners shall not delay the scan. The scan shall fail on any violation and on any incomplete result (a check axe could not decide) unless `e2e/axe-incomplete.ts` accepts it with a reason: a rule for one lab (a known defect names its issue), or a rule and message any lab may leave, such as a popup that mounts only while open. A `scrollable-region-focusable` violation is not one when every element it names sits in a chat transcript's message with `tabindex="-1"`: the transcript is one Tab stop and puts a message's controls, scrolling blocks included, back in the tab order when the reader enters the message ([UIC-CHAT-TRANSCRIPT-3.1](CHAT-TRANSCRIPT.md#uic-chat-transcript-31---one-tab-stop)), a path the chat's own tests check. `color-contrast` incomplete results are not gated: axe cannot resolve the background behind text over pseudo elements, overlapping layers, images and gradients, which the reference sheet draws throughout, while every contrast it can measure is decided as a violation or a pass.

Implementation: `e2e/fixtures.ts`, `e2e/axe-incomplete.ts`
Verification: `e2e/lab-harness.spec.ts`

### UIC-LABS-3.4 - Accessible in both themes

Every lab shall pass axe with the reference stylesheet in its light theme and in `?theme=dark`, to catch automated accessibility regressions and reference-palette contrast failures in either theme. One page load scans both, switching the theme in place through the lab chrome. Component specs leave that scan to the sweep (`e2e/accessibility.spec.ts`) rather than reloading their lab dark only to scan it again; a lint restriction keeps such a reload out.

Implementation: `labs/reference/base.css`, `eslint.config.js`
Verification: `e2e/accessibility.spec.ts`, `test/lint-rules.test.ts`

### UIC-LABS-3.5 - One token set

The reference stylesheet shall draw every color, type size and weight, radius, focus ring, state opacity, duration, tint and indent from the tokens `labs/reference/base.css` defines on the root (`--ref-*`), with dark values under `data-theme="dark"`: surfaces and text, accent and tones (each tone with a `-fill` that keeps its contrast under `--ref-on-fill`), tint levels for `color-mix`, the search highlight, eight category colors (with fills) for series and avatars, the type, radius and duration scales, focus rings, the scrim, and the dirty mark: a changed, unsaved field colors its whole frame with `--ref-dirty` (or, without a frame of its own, takes `--ref-dirty-outline`), like the validation colors, rather than a bar on one edge. A token that only aliases another in every theme is written as `var()` of it, so no two tokens hold the same literal color. Partials, and every rule of the base outside its token blocks, use no literal a token covers, except a declaration marked `token-exempt:` with its reason (white paper, scanner contrast, a ring over any color, an alpha mask). A token scoped to one partial is named `--ref-<partial>-…` and exists only for sizes that partial varies by its own data attributes. Every token defined is used, every token used is defined, and measured properties (`--ui-*`) carry a fallback only where the component sets them conditionally. Every custom property the stylesheet defines or reads is in one of three namespaces: an authored token (`--ref-*`, including each partial's own `--ref-<partial>-…` variables, and with no color literal unless marked `token-exempt:`), a measured property (`--ui-*`) that a component publishes and some spec's hook table declares, which the stylesheet reads but never defines, or a listed interop variable of a third-party engine (React Aria's `--disclosure-panel-height`; the PDF.js text layer's scale, font and rotation variables), used only in the partials that style that engine's output. Any other name is rejected. The typefaces are Geist (`--ref-font`) and Geist Mono (`--ref-mono`), each ahead of a system stack. The reference stylesheet names them but loads neither: hosts may opt into `fonts.css` (UIC-LABS-1.9), serve their own faces, or use the system stacks. The lab pages load the same optional font stylesheet and self-hosted assets, built from the `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` development dependencies. Font shorthands shall use the same type tokens. Line heights are unitless or rem, so a line box grows with the type at a larger root font size; only a code view (a rule on `--ref-mono`) fixes its line height in pixels, to keep its lines on a grid; spinner rotations share one `ref-spin` animation in the base. Spacing (padding, margin, gap and offsets) is deliberately literal: each value is local to its component's layout, written in pixels, and no spacing scale is checked. Constructs several partials need are written once in the base: one spinner ring (`--ref-spinner-size`, a ring open on one side in its text color), one visually hidden selector list and one hidden-scrollbar selector list (`scrollbar-width` with the WebKit pseudo-element), which partials extend rather than copy, and a built-in glyph pinned to a size takes `--ref-icon-size-sm`, `-md`, `-lg` or `-xl` (12, 14, 16 and 20 pixels). A literal z-index stays on the in-page scale, 0 to 4 (sticky parts up to 3, overlay scroll tracks at 4); a part that must cover more portals onto an overlay layer, whose z-index comes from the layer scale.

Implementation: `labs/reference/base.css`, `scripts/check-reference-tokens.mjs`
Verification: `test/reference-tokens.test.ts`, `e2e/accessibility.spec.ts`

### UIC-LABS-3.6 - Stable state layout

A state a person or a field moves through (hover, press, focus, selection, the current item, dirty, validation, pending, dragging and disabled) shall leave the reference layout as it was: no state rule sets a box's display, type size or weight, letter spacing, line height, width, height, padding, margin, border width, gap, grid tracks or flex basis. The stylesheet marks a state with color, background, outline, shadow, opacity or a positioned part instead, and keeps room for what a state adds: a field keeps one line for its message and the restore button's place at the end of its control row (fields embedded in a row, cell or toolbar opt out, so they stay as tall as their control), and a pending button draws its spinner over its kept icons and label. A declaration marked `layout-exempt:` with its reason may differ (a label that reserves its selected weight, a skip link that appears on focus). Read-only, expanded, editing, empty and loading are modes, which may change the layout. Every selector in a comma-separated group shall satisfy this rule, including selectors before the last line. State matrices used for layout comparison keep the displayed content the same; a control sized to its content demonstrates empty placeholders and revealed saved values separately, including their wrapping in narrow columns.

Implementation: `labs/reference/field.css`, `labs/reference/button.css`, `scripts/check-reference-tokens.mjs`
Verification: `test/reference-tokens.test.ts`, `e2e/stable-states.spec.ts`

### UIC-LABS-3.7 - Control scale

Every single-line control in the reference stylesheet shall take its height from its `data-size` on one scale, whatever its content and the type around it: `--ref-control-height-xs`, `-sm`, `-md` and `-lg` in `labs/reference/base.css` (1.25, 1.5, 1.75 and 2rem: 20, 24, 28 and 32 pixels at the default 16 pixel root). Each control family resolves its size to one derived property, `--ref-control-height`, once on its `data-size` root in `labs/reference/base.css`; its rules read that property and define no height alias of their own, so overriding a step of the scale moves every control of that size. The control scale and the type scale are in rem, so a reader's browser font-size preference enlarges both, and the document base leaves the root at that preference, giving the body the base type step instead; container and media query thresholds use rem too, which the token check enforces. That covers buttons and icon buttons, menu triggers, segmented choices, search boxes, comboboxes, menubar triggers, menu rows, the box of every field (fields default to `md`, 28 pixels) and the rows of checkboxes, switches and radios. Single-line inputs (any `__input` or `__search-input` hook), search inputs, table editors and option rows take a control height or a rem height, never pixels; a height built on a token less a border, and a multi-line field's input, are allowed. A control sets its own type size and line height from its size, so neither the label nor inherited type sets its height. A control's height is a fixed `height`; only content that wraps by design (a sentence button, tags or chips past one line, a label that wraps beside a box) grows past it, from a `min-height` at the same step. Buttons inside a control fit its box, and a field's restore and help buttons take the size below the field's. `scripts/check-reference-tokens.mjs` rejects a `[data-size]` rule that gives a control the height of another step, or sizes a size variant of an element whose height comes from the scale off the scale. The Control Sizes lab draws every control at every size with short content, long content, and inside 24 pixel type at double line height. That includes PinInput, RelativeDateField, FormulaBar and ZoomControl, and the PeoplePicker at the sm, md and lg sizes it takes. A PIN cell is the one deliberate exception: it holds one large character, so it is the control height plus 4 pixels wide and plus 8 pixels tall, and it follows an overridden step like any control. A visible type sample shows the surrounding typography independently of the control. Checkbox and radio groups show several choices, and size samples omit an empty field message's reserved line. A chip-like control (Badge, TagGroup tags, TagsInput tags, Combobox and SelectField chips, and the pickers built on them) keeps its height but shows descenders, capitals and accents whole: a label that clips its overflow for an ellipsis extends its clip box past a tight line box without changing the chip's size, and the lab's "Chips keep whole letters" section draws each at every size with such words.

Implementation: `labs/reference/base.css`, `labs/reference/field.css`, `labs/reference/button.css`, `labs/reference/badge.css`, `labs/reference/tag-group.css`, `scripts/check-reference-tokens.mjs`, `labs/src/control-sizes.lab.tsx`, `labs/src/control-sizes-chips.tsx`, `labs/src/control-sizes-more.tsx`
Verification: `test/reference-tokens.test.ts`, `e2e/control-sizes.spec.ts`

### UIC-LABS-3.8 - Field frames

Every field frame in the reference stylesheet, the box a value is typed or picked in (fields, search boxes, comboboxes, pickers, rich text and code editors, message composers, and the inputs of find bars, formula bars, menus, tables and property strips), shall draw from the field frame tokens in `labs/reference/base.css`, so every frame reads alike: `--ref-field-fill` with a `1px solid var(--ref-field-border)` border while it takes input, and `--ref-field-fill-inactive` once read-only, with a dashed border, or disabled, with muted text. A disabled field marks its frame rather than fading: neither the field nor the frame lowers its opacity, so the fill stays visibly grey and the label keeps full contrast. Controls without a frame (checkboxes, radios, switches, sliders) keep `--ref-disabled-opacity`. A focused frame turns its border to `--ref-focus` with `--ref-focus-ring-thin` around it, and `scripts/check-reference-tokens.mjs` rejects a focus ring built by hand. Validation and dirty marks color the frame's border, and the frame's height comes from the control scale ([UIC-LABS-3.7](#uic-labs-37---control-scale)).

Implementation: `labs/reference/base.css`, `labs/reference/field.css`, `labs/reference/text-field.css`, `labs/reference/message-composer.css`, `scripts/check-reference-tokens.mjs`
Verification: `e2e/field-frames.spec.ts`, `test/reference-tokens.test.ts`

### UIC-LABS-3.9 - Reduced motion

Under `prefers-reduced-motion: reduce`, every hook element of the reference stylesheet and its pseudo-elements shall settle at once: one rule in `labs/reference/base.css` drops every animation and transition duration to zero, so enter and exit animations still end, spinners rest as a still ring and transition delays stay. A partial adds its own reduced-motion override only to draw a different still state.

Implementation: `labs/reference/base.css`
Verification: `e2e/reduced-motion.spec.ts`

### UIC-LABS-3.10 - Forced colors and more contrast

Under `forced-colors: active` the system drops every `box-shadow`, so a focus halo alone would vanish: every focused hook element (`:focus-visible` or `data-focus-visible`) of the reference stylesheet shall take a 2 pixel outline in the system `Highlight` color, inset so a scrolling list cannot clip it, and the halos stay as decoration in other modes. Under `prefers-contrast: more`, borders take `--ref-border-strong` in both themes.

Implementation: `labs/reference/base.css`
Verification: `e2e/forced-colors.spec.ts`

### UIC-LABS-3.11 - shadcn/ui stylesheet

`labs/shadcn.css` shall be a second stylesheet on the same hooks that reads as shadcn/ui at a glance, after the default style of its website ("nova", `apps/v4/registry/styles/style-nova.css` in `shadcn-ui/ui`). It is a general impression, not a one to one copy, and it leaves the reference stylesheet unchanged. Its import list, generated by `npm run new:lab -- --sync` and checked by `npm run check:labs`, puts together three parts:

- `labs/shadcn/tokens.css`, in the lowest layer `ui-shadcn-tokens`: shadcn/ui's neutral theme as default values for its tokens (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--radius`, `--chart-1` to `--chart-5`, the sidebar's `--sidebar`, `--sidebar-primary`, `--sidebar-accent`, `--sidebar-border` and `--sidebar-ring`, each with its `-foreground` where shadcn/ui has one), plus the tones shadcn/ui leaves to the app (`--success`, `--warning`, `--warning-fill`, `--warning-foreground`, `--info`). Dark values apply under shadcn/ui's `.dark` class and under `data-theme="dark"` on the document root or a host subtree. A host that defines its own shadcn/ui theme, unlayered as `shadcn init` writes it, replaces these values and themes the components with it, without Tailwind.
- Every reference partial, unchanged, in the `ui-reference` layer.
- `labs/shadcn/bridge.css`, then the component partials `labs/shadcn/<name>.css` in the reference partials' order, in the `ui-shadcn` layer above it. The bridge adapts the reference colors, fonts (`--font-sans`, `--font-mono`, falling back to Geist), radius scale from `--radius` and focus mark to shadcn/ui's tokens. These theme-dependent values resolve again on `.dark` and `[data-theme]` elements. The focus mark draws a solid edge from the ring and foreground colors with a translucent outer halo. The default type and control scales give 14 pixel text and control heights of 24, 28, 32 and 36 pixels. Fills under `--ref-on-fill` take the lightness that keeps their contrast with the page's `--primary-foreground`. A container with `data-ui-scale="compact"` gives the controls inside it the reference sheet's dense heights and type, including controls inside a nested theme boundary. Each component partial is named after the reference partial whose component it redraws, so work on separate components stays in separate files. Where a partial is hand-matched, it follows the nova component state by state (sizes, paddings, radii, type, fills, borders and focus rings, light and dark), keeping only the differences accessibility or our API require: buttons (with toggles, a button with a pressed state, as shadcn/ui's toggle), badges, segmented choices (as shadcn/ui's joined toggle group), links, and the fields: inputs, textareas, text fields, selects, checkboxes, radios, switches, input groups (the group drawn as the field), field layout, fieldsets and forms, the overlays: dialogs, alert dialogs, sheets, popovers, hover cards and tooltips, the menus: menus (dropdown, context and menubar menus alike), menubars, command palettes, comboboxes, the select field's list and toasts, and the navigation and structure: tabs, breadcrumbs, pagination, cards, disclosures and accordions, banners, shortcut keycaps, skeletons, progress bars and meters, avatars, empty states, navigation rails (on shadcn/ui's sidebar tokens), list rows (with their header and footer lines, leading media and separators), scroll regions and split views (the split view's in-flow handle line leaves the dock panel's and navigation rail's handles as invisible bands straddling their edge, as shadcn/ui's sidebar rail), and PIN inputs (as shadcn/ui's input OTP) and button group separators and text boxes. The component partials redraw the controls that carry the impression: button variants (secondary as a grey fill, primary as the dark fill with a lighter hover, tertiary as the outline, destructive as a tint, ghost and link), checkboxes, radios and switches on the input color, tabs as a muted pill list with a raised selected tab, pill badges, cards with a hairline ring and a muted footer, dialogs over a light blurring scrim, sheets, popovers, menus and the inverted tooltip.

With the default light and dark palettes, a focused Button shall show a keyboard indicator with at least 3:1 contrast against the canvas, including ghost and destructive variants. Under `prefers-contrast: more`, editable field frames use the strong border token. At a constrained width the one-line Combobox frame and its one-line options follow the selected control size, while wrapped content can grow. A native SelectField reserves space for the chevron at the inline end in both text directions.

`scripts/check-shadcn-stylesheet.mjs`, run by `npm run check:labs`, keeps the parts to the rules that apply to them: every hook class the bridge and the component partials select is one a reference partial draws, so a renamed hook fails; each component partial has a reference partial of the same name, and every selector in it names a hook that reference partial draws; every custom property they read or define is a reference token, a shadcn/ui token or one of the bridge's own `--ref-shadcn-*` values; literal colors appear only in the token defaults and the bridge; a component partial defines no shadcn/ui token, and only the bridge defines `--ref-shadcn-*` values; and no rule styles the lab page. Every lab shall pass axe under the shadcn/ui stylesheet in its light and dark themes, as under the reference stylesheet ([UIC-LABS-3.4](#uic-labs-34---accessible-in-both-themes)).

Implementation: `labs/shadcn.css`, `labs/shadcn/tokens.css`, `labs/shadcn/bridge.css`, `labs/shadcn/button.css`, `scripts/lib/labs.mjs`, `scripts/new-lab.mjs`, `scripts/check-labs.mjs`, `scripts/check-shadcn-stylesheet.mjs`
Verification: `test/shadcn-stylesheet.test.ts`, `e2e/accessibility.spec.ts`, `e2e/lab-harness.spec.ts`, `e2e/shadcn-stylesheet.spec.ts`

### UIC-LABS-3.12 - No development warnings

Every lab shall render, and take 40 presses of Tab, in a development build without a React or React Aria warning or error in the console and without a page error. `e2e/lab-warnings.spec.ts` builds the labs in development mode once per worker (`node scripts/build-labs.mjs --dev --outdir <dir>`, which writes outside `labs/build` and leaves the package's font files alone) and loads those scripts in place of the production ones. Messages from the browser itself or a third-party engine (a failed resource load, the PDF engine's own warnings) do not count, and a known message waiting on its own fix is listed with that fix in the spec, until the fix lands.

Implementation: `scripts/build-labs.mjs`, `labs/src/`
Verification: `e2e/lab-warnings.spec.ts`

## UIC-LABS-4 - Lab shell for other libraries

### UIC-LABS-4.1 - Lab bar

The package shall export the lab toolbar from `@flamboyantengineer/ui-components/labs` (built to `dist/labs/`), so a library built on this one gives its own labs the same top bar: `LabBar` draws the page's `title`, an "All labs" link to `indexHref` that carries the current settings in its query string, preserving other parameters and its fragment (none when `indexHref` is null, as on the index itself), the stylesheet picker (UIC-LABS-2.1) and the theme switch (UIC-LABS-2.2). It starts from `defaultSettings` and reports every committed change through `onChange`. `LabSettings` holds the `stylesheet` (`LabStylesheet`: `none`, `reference`, `shadcn` or a `custom` URL), the `theme` and the `themeAttribute`. It forwards `ref` to its root `<div>`. The bar is lab tooling, not a styled component: it emits no hook classes, marks its parts with `data-lab-part` in the reserved lab namespace, and carries its styles only in the shadow root `mountLabBar` gives it (UIC-LABS-2.4).

Implementation: `src/labs/index.ts`, `src/labs/lab-bar.tsx`, `package.json`, `scripts/check-package.mjs`, `scripts/check-public-types.mjs`
Verification: `src/labs/lab-bar.test.tsx`, `test/package.test.ts`

### UIC-LABS-4.2 - Mounting and first paint

`mountLabBar({ host, title, indexHref, storage, referenceStylesheet, shadcnStylesheet, onSettingsChange })` shall read the settings from the page's query string, then `storage`, then the defaults (UIC-LABS-2.3), apply them, and render `LabBar` into a shadow root on `host` (labelled "Lab settings"). Each change is applied, remembered in `storage` (a `UiStorage`, or null to remember nothing) and written to the page's query string; `onSettingsChange` receives the settings and their query string when the bar mounts and after every change, so an index page can carry them into its links. `mountLabBar` returns the settings it started from. `bootLabSettings({ storage, referenceStylesheet, shadcnStylesheet })` shall read and apply the same settings without rendering, for a classic script in the page head (UIC-LABS-2.5). `referenceStylesheet` is the URL the Reference option loads, `build/reference.css` by default, and `shadcnStylesheet` the URL the shadcn/ui option loads, `build/shadcn.css` by default. A refused adapter read falls back to the next default and a refused write still lets the current choice take effect. The page supplies the storage adapter.

Implementation: `src/labs/mount-lab-bar.tsx`, `src/labs/lab-settings.ts`
Verification: `src/labs/lab-bar.test.tsx`

### UIC-LABS-4.3 - Lab server

The package shall ship the lab server (UIC-LABS-1.1) as the `ui-components-labs` command, so a library built on this one serves its own labs the same way: `ui-components-labs [--dir labs] [--port <port>] [--host 127.0.0.1] [--strict-port]` serves `--dir`, relative to the working directory, as plain static files, defaulting to port 4173 or `LABS_PORT`, and moves to the next free port when that one is taken unless `--strict-port` is given. The printed URL brackets IPv6 host addresses. The command and the module it runs use only Node's built-in modules, so it runs from an install without this repository's development dependencies.

Implementation: `bin/serve-labs.mjs`, `bin/lab-server.mjs`, `package.json`, `scripts/check-package.mjs`
Verification: `test/serve-labs.test.ts`, `test/package.test.ts`
