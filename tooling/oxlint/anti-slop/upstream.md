# Vendored anti-slop rules

Source: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), commit `63dbb09f73438e550a6991dc6d778f979ffbf183`, MIT (upstream `LICENSE`, kept verbatim as `license`, since names here are kebab-case).

`scripts/vendor-anti-slop.mjs` copied these files from the upstream `src/`, stripped their TypeScript types with Node's `stripTypeScriptTypes` (types only: every statement is upstream's) and formatted them with this repository's Prettier options:

- `rules/no-module-mocking.ts`
- `rules/no-unknown-parameters.ts`
- `shared/scope.ts`, `shared/function-parameters.ts` (imported by the two rules)

`index.js` registers only those two rules. Repositories load this folder from their installed copy of the package, and Node strips types only outside `node_modules`, so it ships JavaScript. The upstream RuleTester suites stay upstream; `test/oxlint.test.ts` checks the rules through the shared configuration. To update, clone upstream, run `node scripts/vendor-anti-slop.mjs <checkout>`, review the diff and update this file.

## Which tool owns each anti-slop check

The Cloudflare preset (`@cloudflare/oxlint-config` 0.2.0, through `@nkzw/oxlint-config` 4.1.0) already ships twelve of upstream's eighteen generic rules as its `quality/` plugin, plus `oxc/no-accumulating-spread`. Each check has one owner:

| Upstream rule                               | Owner                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `no-array-filter-map`                       | preset, `quality/no-array-filter-map`                                                         |
| `no-reduce-accumulator-copy`                | preset, `quality/no-reduce-accumulator-copy` (with `oxc/no-accumulating-spread`)              |
| `no-chained-type-assertions`                | preset, `quality/no-chained-type-assertions`                                                  |
| `no-conditional-empty-object-spread`        | preset, `quality/no-conditional-empty-object-spread`                                          |
| `no-known-value-widening`                   | preset, `quality/no-known-value-widening`                                                     |
| `no-object-parameters`                      | preset, `quality/no-object-parameters`                                                        |
| `no-reflect-apply`, `no-reflect-get`        | preset, `quality/no-reflect-apply`, `quality/no-reflect-get`                                  |
| `no-unknown-returns`                        | preset, `quality/no-unknown-returns`                                                          |
| `no-unknown-type-aliases`                   | preset, `quality/no-unknown-type-aliases`                                                     |
| `no-unsafe-dictionary-type`                 | preset, `quality/no-unsafe-dictionary-type`                                                   |
| `no-widen-then-assert`                      | preset, `quality/no-widen-then-assert`                                                        |
| `no-module-mocking`                         | vendored here, unit tests only                                                                |
| `no-unknown-parameters`                     | vendored here                                                                                 |
| `require-safety-comment-for-type-assertion` | omitted: the preset's type-aware `typescript/no-unsafe-type-assertion` owns assertions        |
| `require-readable-spacing`                  | omitted: Prettier owns layout, and adopting it means a mass autofix (31,000 findings)         |
| `no-runtime-typeof`                         | omitted: components narrow their documented prop unions (`string \| ReactNode`) with `typeof` |
| `no-shape-in-symbol-names`                  | omitted: `shape` is a public prop and hook name here (avatars, skeletons, segmented controls) |
| Effect rules (`anti-slop-effect/*`)         | omitted: no repository uses Effect                                                            |

## This repository's own rules

`tooling/oxlint/local/` holds the anti-slop rules written here, not vendored: `anti-slop-local/no-namespace-spy-replacement` closes the gap `no-module-mocking` leaves, a `vi.spyOn` on a module namespace that replaces the export.
