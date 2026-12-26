# Tooling

The development checks and configuration that this repository shares with the libraries built on it. They ship in the package's `tooling/` folder, so a repository that pins this package by commit runs the same checks at the same commit. Tooling is development-time only: no component, entry point or host bundle reaches it.

## UIC-TOOLING-1 - Publishing

### UIC-TOOLING-1.1 - A folder in the package

The package shall ship `tooling/` as plain ES modules with JSDoc types, which need no build, and export its configuration as `./tooling/eslint` (`tooling/eslint.mjs`), `./tooling/oxlint` (`tooling/oxlint.mjs`) and `./tooling/prettier` (`tooling/prettier.json`). No module in `src/` shall import `tooling/`, and no module in `tooling/` shall import React or library source, so installing the package for its components adds nothing to a host's bundle. `npm run check:structure` enforces both directions.

Implementation: `package.json`, `scripts/structure-rules.mjs`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-1.2 - Repository configuration

Each repository that runs the shared checks shall hold its own settings in a `tooling.config.mjs` at its root, whose default export names the requirement ID prefix and hook prefix of its specs (`specs`), the directories whose names are kebab-case, the directory whose cycles count and the layers of `src/` with the layers each may import (`structure`), its own structure rules as a function that returns problems (`structure.rules`), and vendored files the reference check compares with the installed package file they copy instead of scanning (`references.verbatim`). A check that needs the file and finds none shall fail and name it.

Implementation: `tooling/config.mjs`, `tooling.config.mjs`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-1.3 - One command

The package shall install the bin command `ui-components-tooling <command> [options]`, with the commands `check-exports`, `check-references`, `check-specs`, `check-structure`, `lint-oxlint` and `mutation-freshness`. A command runs against the working directory, which npm sets to the package root for its scripts; an unknown or missing command prints the usage and exits with status 2. The tools the shared configuration and checks load (ESLint, `@eslint/js`, `typescript-eslint`, `eslint-plugin-simple-import-sort`, `globals`, Prettier, TypeScript, Oxlint, `@oxlint/plugins` at Oxlint's exact version, `@cloudflare/oxlint-config`, `tsrs` and `eslint-plugin-playwright`) shall be development dependencies of this repository and of each repository that runs the tooling, never peer dependencies of the package, so a host that only renders components resolves none of them and a tool's own pins (such as vite-plus pinning Oxlint) cannot fail its install.

Implementation: `tooling/bin.mjs`, `tooling/lib/script.mjs`, `package.json`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-1.4 - Script library

The package shall export the helpers its scripts share as `./tooling/lib/<name>.mjs`, so a repository's own scripts use the same ones: `script.mjs` (the root, file listing, options and problem report), `npm.mjs` (npm run through one helper on every platform), `tar.mjs` (gzipped tar archives written and read in Node, accepting dot-prefixed names within the destination and rejecting an incomplete payload before writing the affected file or an entry that leaves the target directory), `unexported-types.mjs` (public declarations that name a type the package does not export), `imports.mjs` (the import graph and its cycles) and `markdown-links.mjs` (relative links between Markdown files). Each has its types beside it (`<name>.d.mts`), so a TypeScript script can import it.

Implementation: `package.json`, `tooling/lib/npm.mjs`, `tooling/lib/tar.mjs`, `tooling/lib/unexported-types.mjs`
Verification: `test/tooling.test.ts`, `test/script-lib.test.ts`

## UIC-TOOLING-2 - Checks

### UIC-TOOLING-2.1 - No host references

`check-references` shall scan every tracked and untracked, non-ignored file and file path (or every file under `--dir <path>`) against one shared, base64-encoded denylist (`tooling/reference-denylist.json`), and fail naming each file, line and denylist entry it matches, including zero-width matches at Unicode code points. `--encode <regex> [flags]` prints a new entry, and `--denylist <path>` reads another list of the same shape. A file listed in `references.verbatim` passes only when it is byte for byte the installed package file it copies.

Implementation: `tooling/check-references.mjs`, `tooling/reference-denylist.json`
Verification: `test/check-references.test.ts`

### UIC-TOOLING-2.2 - Specs

`check-specs` shall validate `specs/` against the format in [README.md](README.md), with the repository's requirement ID prefix: unique IDs with `Implementation:` and `Verification:` lines (a requirement whose statement starts with `Withdrawn.` needs neither), numbering, existing paths, listed tests that each name the ID itself (not a longer ID it starts), `## Hooks` tables in the repository's hook prefix, component directories and exported utils that some requirement implements, reference partials that style each class hook and read each measured property, relative links in `specs/` and `docs/`, and requirement IDs that the specs' running text, `src/`, `e2e/` and `labs/src/` name but no spec defines (a group name counts as defined by its group heading). Link checks skip fenced examples, retain inline code text in heading anchors, disambiguate repeated anchors and report malformed percent encoding with its source line. With `everyModuleImplemented`, every library module in `src/` (tests and `index.ts` files aside) shall be the `Implementation:` of some requirement.

Implementation: `tooling/check-specs.mjs`, `tooling/lib/markdown-links.mjs`
Verification: `test/check-specs.test.ts`

### UIC-TOOLING-2.3 - Structure

`check-structure` shall fail on a file or directory name that is not kebab-case under `structure.names`, an `index.ts` in `src/` that does anything but re-export, a relative import from library source that leaves `src/`, an import from one layer of `src/` to a layer it does not list, a Node module imported by a browser layer, and a cycle of library modules (with `cyclesAcross`, only a cycle that spans two of its directories; type-only imports count only with `typeImportCycles`). Literal dynamic imports follow the same layer rules, and inline import types follow the configured type-cycle rule. It then adds the problems of `structure.rules`.

Implementation: `tooling/check-structure.mjs`, `tooling/lib/imports.mjs`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-2.4 - Needless exports

`check-exports` shall fail on a declaration that a library module in `src/` exports when no entry point reaches it and no other library module, test or file under `labs/`, `e2e/`, `examples/`, `test/` or `scripts/` references its symbol. Entry points are the `./dist/` targets of the package's `exports` map, read as `src/` modules, and `exports.entries`. An export wildcard shall match nested paths. A type another module's declarations infer, a re-export, or a module namespace reference counts as a use. It shall resolve references with the repository's own TypeScript. `--fix` drops the `export` keyword of each flagged declaration its own file still uses. It removes the keyword from all signatures of an overloaded function together. A shared binding declaration that also exports another name requires a manual edit. One used nowhere is reported for deletion.

Implementation: `tooling/check-exports.mjs`, `tooling/package-entries.mjs`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-2.5 - Oxlint baseline

`lint-oxlint` shall run Oxlint with the repository's `oxlint.config.mjs` over the repository and compare its findings, counted by file and rule, with `oxlint-baseline.json`. It shall fail naming every finding of a file and rule that has more findings than the baseline holds, every finding Oxlint reports without a rule, every `oxlint-disable` comment (or rule named in one) that suppresses nothing, and every baseline entry that holds more than are left, so the baseline only shrinks. An unused disable comment is never held: it would hide the next finding on its line. Unused `eslint-disable` comments, which Oxlint also reads, are ESLint's to report. Every run shall end with the rules that `oxlint-disable` comments turn off, counted by rule, also written to the GitHub Actions job summary when there is one. `--prune` lowers each entry to the findings left and never raises one; `--update` rewrites the baseline from the current findings, for adopting a rule, and review reads its diff.

Implementation: `tooling/lint-oxlint.mjs`, `tooling/lib/oxlint-baseline.mjs`, `oxlint-baseline.json`
Verification: `test/oxlint.test.ts`

### UIC-TOOLING-2.6 - Mutation freshness

The StrykerJS policy shall mutate the library's pure-logic modules, those with no React and no DOM that have their own unit tests beside them (the relation matrix navigation, the merge, tree, scale, pivot, CSV, JSON codec, number, path, selection and message format modules), and run only those unit tests, with a floor of 85. StrykerJS is not a development dependency, so an ordinary install leaves it out: `npm run test:mutation` (`scripts/test-mutation.mjs`) installs `@stryker-mutator/core` and `@stryker-mutator/vitest-runner` at the one exact version the script pins into `node_modules`, without saving them to the manifest or the lockfile and only when that version is not already installed, then runs StrykerJS with the arguments it was given. The script is a policy file, so a new StrykerJS version runs the suite again.

`mutation-freshness` shall run the steps of the `Mutation freshness` check, with the `mutation` settings of `tooling.config.mjs` (workflow file, StrykerJS job name, policy files, report path). The policy identifier is a hash of the policy files: the mutated scope, the runner settings and the floor. `decide` shall read the completed StrykerJS jobs of the workflow's last 168 hours from GitHub Actions run history, each with its UTC completion time and the result record it wrote, and shall reuse the newest passing run of the current policy that tested the candidate's tree, or failing that the newest one of the target branch: a run on that branch, or a pull request or queue candidate whose tested tree is the tree that landed there. The newest run of a scope decides, so an older pass never hides a newer failure, and a run without a readable record counts as a failure even when its job concluded successfully. It shall ask for a run when none qualifies, when the result is 168 hours old or older, when the newest qualifying run failed, or when the policy changed. A run of an unmerged candidate counts only for that candidate. `record` shall turn StrykerJS's JSON report into the result record (policy, tree, commit, target branch, event, score, floor, killed, survived, uncovered and timed-out counts), list the surviving mutants in the job summary and annotate them, and fail on a missing, empty or unreadable report, a score below the floor or a failed StrykerJS run. A reuse writes no record, so it never moves the window. A GitHub call that answers with a server error is tried up to four times, waiting 1, 2 and 4 seconds between tries; a client error fails at once.

The workflow (`.github/workflows/mutation.yml`) runs on pull requests opened, reopened and updated, on merge queue candidates and on demand (which always runs the suite). Its StrykerJS job runs `npm run test:mutation` and then prunes the install back to the lockfile, so a `node_modules` cache it saves holds no StrykerJS. Its final job, `Mutation freshness`, reports on every event: it passes on a deliberate reuse or a passing run and fails when the evidence job failed or was cancelled, the suite failed, or the suite was skipped although the evidence asked for a run.

Implementation: `tooling/mutation-freshness.mjs`, `tooling/lib/mutation-freshness.mjs`, `.github/workflows/mutation.yml`, `stryker.config.mjs`, `vitest.mutation.config.ts`, `scripts/test-mutation.mjs`, `tooling.config.mjs`
Verification: `test/mutation-freshness.test.ts`

## UIC-TOOLING-3 - Shared configuration

### UIC-TOOLING-3.1 - ESLint

`createBaseConfig` shall return the ESLint configuration every repository starts from: sorted, single, inline-type imports and unused-variable rules everywhere; the TypeScript rules and no `enum` (`ENUM_SYNTAX`, exported for repositories that add their own restricted syntax) in the typed files, among them, unless `typeAware` is false, the type-aware ones (`switch-exhaustiveness-check` with a `default` counting as exhaustive for a union, `no-floating-promises`, `no-misused-promises`, `only-throw-error` and `prefer-promise-reject-errors` allowing a rethrown `any` or `unknown`), which load the TypeScript program through `projectService` from `tsconfigRootDir`; with `typeAware: false`, ESLint reads no types and a repository runs those rules in Oxlint (UIC-TOOLING-3.3); no default exports outside the listed loaders; the size limits and naming convention in library source, with PascalCase functions and parameters when `components` is set; Node globals in the Node files; and `directives/require-reason` everywhere, which rejects an `eslint-disable` comment that names no rule or gives no reason after `--` (a comment that names no rule is reported at the file's start, which it cannot cover). A repository adds its own rules after it.

Implementation: `tooling/eslint.mjs`, `tooling/lib/eslint-directives.mjs`, `eslint.config.js`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-3.2 - Prettier

`tooling/prettier.json` shall hold the shared Prettier options, which a repository's `.prettierrc.json` names as the string `"@flamboyantengineer/ui-components/tooling/prettier"` (this repository: `"./tooling/prettier.json"`).

Implementation: `tooling/prettier.json`, `.prettierrc.json`
Verification: `test/tooling.test.ts`

### UIC-TOOLING-3.3 - Oxlint

`createOxlintConfig` shall return the Oxlint configuration every repository starts from: the Cloudflare preset (`@cloudflare/oxlint-config`, type-aware) with the anti-slop rules it lacks that fit these libraries (`anti-slop/no-unknown-parameters`, and `anti-slop/no-module-mocking` in unit tests), vendored with their license and provenance in `tooling/oxlint/anti-slop/`, and this repository's own `anti-slop-local/no-namespace-spy-replacement` in unit tests (`tooling/oxlint/local/`), which rejects `vi.spyOn` on a module namespace import when the spy then replaces the export (`mockReturnValue`, `mockImplementation` and the other `mock…` setters, chained or through the variable that holds the spy) and allows a spy that only watches; Vitest's assertion, `expect`, focus and `require-to-throw-message` rules in the repository's unit tests and Playwright's assertion, focus, `no-wait-for-timeout`, `no-force-option` and `prefer-web-first-assertions` rules in its browser tests, never one in the other's files, with `expect…` and `assert…` helpers counting as assertions; console output allowed in its command-line scripts; and every rule the shared ESLint configuration (`ESLINT_OWNED_RULES`) or the repository (`eslintOwned`, such as `REACT_HOOKS_RULES`) enables turned off, so each finding has one owner. With `typeAwareFiles`, Oxlint runs `TYPE_AWARE_RULES` there: the type-aware rules of the shared ESLint configuration by their Oxlint names (`typescript/…`), with the same options, at error, through the preset's type-aware backend, overriding the preset's own settings and its test-file exceptions for them; a repository passes its typed files with `typeAware: false` to `createBaseConfig`, and without `typeAwareFiles` ESLint owns them. This repository does, so its ESLint reads no types. A repository that runs `eslint-plugin-react-hooks` passes `REACT_HOOKS_RULES` (the React Compiler and hooks rules by their Oxlint names) as `eslintOwned`; without it they stay as the preset sets them. This repository runs no such plugin: its `oxlint.config.mjs` adds overrides after the shared ones that turn those rules and `react/void-use-memo` (the `recommended-latest` set of `eslint-plugin-react-hooks` but its compiler-settings rules `config` and `gating`) on at error in `src`, `labs/src` and `test`, and off in every other file. `tooling/oxlint/anti-slop/upstream.md` records which anti-slop checks the preset supplies, which are vendored and why the rest are omitted. A repository's `oxlint.config.mjs` exports it with its own file scopes.

Implementation: `tooling/oxlint.mjs`, `tooling/oxlint/anti-slop/index.js`, `tooling/oxlint/local/index.js`, `oxlint.config.mjs`, `scripts/vendor-anti-slop.mjs`
Verification: `test/oxlint.test.ts`
