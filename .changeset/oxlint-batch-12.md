---
'@flamboyantengineer/ui-components': patch
---

Read values by their type instead of asserting it. A menu key, option id or stored value that is not one of the expected values is now ignored. A filter value of the wrong type is now drawn as empty text. A JSON key or scalar that does not parse as one throws a `SyntaxError`.
