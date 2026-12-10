---
'@flamboyantengineer/ui-components': patch
---

A Git dependency npm fetches as a tarball without `.git`, as it does from GitHub, gets the commit named in its resolved URL as `gitHead`, and a package folder inside another repository never takes that repository's commit.
