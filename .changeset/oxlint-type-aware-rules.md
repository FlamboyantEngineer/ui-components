---
'@flamboyantengineer/ui-components': patch
---

Shared tooling: `createBaseConfig` takes `typeAware` (default `true`, unchanged). With `typeAware: false`, ESLint skips the type-aware TypeScript rules (`switch-exhaustiveness-check`, `no-floating-promises`, `no-misused-promises`, `only-throw-error`, `prefer-promise-reject-errors`) and reads no types. `tooling/oxlint` exports the same rules with the same options as `TYPE_AWARE_RULES`, and `createOxlintConfig` takes `typeAwareFiles` to run them in Oxlint's type-aware mode. This repository uses both, so ESLint no longer needs a 6 GB heap. A repository that passes neither option lints exactly as before. No API or behaviour change.
