---
'@flamboyantengineer/ui-components': minor
---

The shared tooling checks more of what tests claim. `createOxlintConfig` adds `anti-slop-local/no-namespace-spy-replacement`, which rejects a spy that replaces an export of a module namespace (module mocking by another name), Vitest's `require-to-throw-message`, and Playwright's `no-wait-for-timeout`, `no-force-option` and `prefer-web-first-assertions`. `createBaseConfig` adds `directives/require-reason`: every `eslint-disable` comment names its rules and says why after `--`. `ui-components-tooling lint-oxlint` fails on an `oxlint-disable` comment that suppresses nothing and lists the rules disable comments turn off, also in the job summary. A repository that adopts the new rules holds its existing findings with `lint-oxlint --update`.
