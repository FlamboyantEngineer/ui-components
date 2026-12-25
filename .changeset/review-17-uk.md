---
'@flamboyantengineer/ui-components': minor
---

`check-specs` asks a withdrawn requirement (its statement starts with `Withdrawn.`) for no `Implementation:` or `Verification:` line, so a removed name needs no test that it is gone.

`check-specs` requires every test a `Verification:` line lists to name the requirement, where one of them was enough. A repository that takes this version drops the paths that do not, or names the requirement in those tests.

The provider strings `more`, `add` and `refresh` are gone from `UiStrings` and from the locale files: no component showed them. A host with its own translations drops the three texts.
