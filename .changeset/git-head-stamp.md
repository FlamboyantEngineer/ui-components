---
'@flamboyantengineer/ui-components': patch
---

A Git-dependency install names the commit it was built from: `prepare` writes it into the installed `package.json` as `gitHead`, and `postpack` takes it back out of a packed checkout.
