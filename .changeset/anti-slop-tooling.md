---
'@flamboyantengineer/ui-components': minor
---

Shared tooling adds Oxlint and mutation testing: `./tooling/oxlint` exports `createOxlintConfig` (the Cloudflare preset, two vendored anti-slop rules, Vitest and Playwright assertion and focus rules, and no rule ESLint already owns), `ui-components-tooling lint-oxlint` holds existing findings in `oxlint-baseline.json` and fails on new ones, and `ui-components-tooling mutation-freshness` runs the steps of the `Mutation freshness` check, which needs a passing StrykerJS run on each target branch every seven days.
