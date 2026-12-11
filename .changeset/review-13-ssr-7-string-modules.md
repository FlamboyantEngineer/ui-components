---
'@flamboyantengineer/ui-components': patch
---

Each component now reads only the text of its own string modules, and each module compiles on first read (SSR-7). A bundle that imports one component no longer carries the English of every component: a Button-only bundle drops from 52.9 KB to 42.1 KB gzip. The English language file stays the single source; `npm run generate:locales` splits it by module. `useStrings()` and `UiStrings` are unchanged.
