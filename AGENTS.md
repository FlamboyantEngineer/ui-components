# Agent Instructions

This repository is a standalone React component library. Read [README.md](README.md), [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/CODING-GUIDELINES.md](docs/CODING-GUIDELINES.md) before changing it. The guidelines are strict: follow every naming, structure, composition and simplicity rule.

## Gates

Before every commit, run the checks that cover your change, not the full suites. All of them must pass:

```sh
npm run lint && npm run lint:oxlint && npm run format:check && npm run typecheck
npm run check:references && npm run check:specs && npm run check:labs && npm run check:structure
npm run check:exports   # `--fix` drops exports only their own file uses
npm run check:client-boundaries   # `--fix` adds the 'use client' directives
npm run test:changed   # unit tests related to your changes since origin/dev
```

- `npm run test:changed` runs `vitest --changed` against `origin/dev`. It covers uncommitted changes and every test that reaches a changed module through its imports. A change to a shared module, such as `src/core`, `src/primitives` or a widely used util, therefore selects many tests; that is expected. A change to `package.json` or the Vitest config reruns everything, so for those changes run the tests of what you touched by path instead (`npx vitest run test/package.test.ts`). Compare with another base with `npx vitest run --changed <ref>`.
- Browser tests: run `npm run build:labs`. Then, for each component, lab (`labs/src/<name>*.tsx`), reference partial (`labs/reference/<name>.css`) or browser test you changed, run its specs and that lab's cross-lab checks:

  ```sh
  npx playwright test e2e/<name>.spec.ts e2e/<name>-*.spec.ts
  npx playwright test e2e/accessibility.spec.ts -g " <name> passes"
  ```

  A change to the lab harness (`labs/src/chrome/`, `scripts/*lab*`, `e2e/fixtures.ts`, `playwright.config.ts`) also runs `e2e/lab-harness.spec.ts` and the whole `e2e/accessibility.spec.ts`.

  Runs record no traces, locally or on CI; to debug a failure, rerun that test with `--trace=on`.

- Changes to exports, public types, entry points or package contents also run `npm run build:package && npm run check:public-types && npm run check:package`. Changes to client boundaries, the build or entry points also run `npm run check:server-components` (it needs the npm registry; set `CHROMIUM_PATH` when Playwright's own browser is not installed).
- Do not run `npm test`, `npm run check` or `npm run test:labs` routinely. CI runs the full suites on every pull request. Run them locally only for a release pull request (`dev` to `main`), when a change reaches across most of the library and the targeted runs cannot show it is safe, or when asked.

`npm run lint` runs ESLint, which reads no types and takes about a minute; the type-aware TypeScript rules run in `npm run lint:oxlint`. Run `npm run format` to fix formatting. Never weaken a lint rule, the denylist or a check to get green.

## Anti-slop findings

`npm run lint:oxlint` runs Oxlint (the Cloudflare preset, two vendored anti-slop rules and one of this repository's own, `tooling/oxlint.mjs`) beside ESLint. Findings that existed when it was adopted are held in `oxlint-baseline.json`; a new one fails. Fix it instead of holding it:

- **Narrow an external value before using it.** Read untrusted input (`JSON.parse`, storage, messages, events) into a typed value at the boundary, with a type guard or parser, instead of widening a value to `unknown` and asserting it back (`value as unknown as T`), passing `unknown` parameters inward, or asserting an unchecked type. An assertion that is genuinely safe states why: `// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- <invariant>`.
- **Exercise the real implementation.** Replace a dependency through a real seam (a prop, the provider adapters, an injected function, a fake that keeps the contract) rather than `vi.mock`, which `anti-slop/no-module-mocking` rejects, or a spy that replaces a module's export, which `anti-slop-local/no-namespace-spy-replacement` rejects.
- **Wait for a state, not a time.** Browser tests control time with `page.clock` (T17) instead of `waitForTimeout`, press what a reader presses instead of forcing a click, and assert through retrying locator assertions. A test that proves nothing happens for a while, or presses a disabled control to prove it refuses, disables the rule with that reason.
- **Assert the user-visible result or the documented model state.** A test needs an assertion (`expect`, or an `expect…`/`assert…` helper that asserts); a test that only waits for something to happen asserts what happened. Never commit `.only`.

Every disable comment, Oxlint's or ESLint's, names its rules and gives the reason after `--`; `lint:oxlint` fails on one that suppresses nothing and prints how many lines each rule is off on. After fixing a held finding, run `npm run lint:oxlint -- --prune`. `--update` re-baselines everything and is only for adopting a rule; review reads that diff.

Review still judges what lint cannot: a production branch that returns a canned result only under test (a check of the environment, a test flag, a hard-coded fixture) deserves review, while a clock or another service supplied through a host adapter or prop is a legitimate test seam. Mutation testing (`npm run test:mutation`, StrykerJS, `stryker.config.mjs`) measures whether the unit tests of the pure-logic modules it mutates notice small changes to them; the `Mutation freshness` check requires a passing run on each target branch at least once every seven days (specs/TOOLING.md, UIC-TOOLING-2.6). A surviving mutant names a behaviour no test asserts: add the assertion, do not lower the floor.

## Rules

- Follow [docs/CODING-GUIDELINES.md](docs/CODING-GUIDELINES.md). `npm run check` enforces the rules it can (lint and `check:structure`); review enforces the rest.
- The TypeScript, Node scripts, security and design rules (`TS`, `R`, `SEC`, `D`) and testing rules `T21` to `T26` are adapted from MIT-licensed rule sets recorded in [docs/coding-rules/README.md](docs/coding-rules/README.md). Read the vendored [design guidance](docs/coding-rules/a-philosophy-of-software-design.mini.md) before designing a module or API.
- Write tests by [docs/TESTING-GUIDELINES.md](docs/TESTING-GUIDELINES.md): TypeScript tests beside the source that name their `UIC-` IDs, role and label queries through `screen`, `userEvent.setup()`, and no test ids.
- Components emit hooks only (`specs/HOOK-CONTRACT.md`): hook classes, data attributes and documented `--ui-*` measured properties. No CSS, no visual inline styles, no styling dependency.
- Build on React Aria Components wherever it has a matching behaviour, imported only through `src/primitives/` (`specs/PRIMITIVES.md`).
- Never name a host application or its domain terms anywhere in the repository, including commit messages and pull request text. Use neutral sample data in labs and tests.
- Every behaviour change updates the component's spec (`specs/`), its tests (which name the `UIC-` IDs) and its lab.
- APIs and styling hooks are experimental until `1.0.0`: use minor changesets for API additions, removals and reorganizations, and patches for fixes that preserve the API. Remove obsolete APIs and migrate repository usage without deprecation periods, compatibility shims or migration notices. Starting at `1.0.0`, incompatible API or hook changes require a major bump. Add a changeset to every pull request that changes the package.
- Persisted state goes through the provider storage adapter; never touch `localStorage` from library source.
