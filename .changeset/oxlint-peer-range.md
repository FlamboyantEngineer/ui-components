---
'@flamboyantengineer/ui-components': minor
---

The lint and check tools the `./tooling` exports load (ESLint and its plugins, `globals`, Prettier, TypeScript, Oxlint, `@oxlint/plugins`, `@cloudflare/oxlint-config`, `tsrs`) are no longer peer dependencies: a repository that runs the tooling lists them as its own development dependencies. Installing the package next to vite-plus 1.10.0, which pins Oxlint 1.97.0, no longer fails. The repository's Oxlint moves to 1.97.0.
