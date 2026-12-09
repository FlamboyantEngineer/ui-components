---
'@flamboyantengineer/ui-components': patch
---

Questionnaire: a read-only questionnaire makes Submit unavailable and never calls `onSubmit`, and a step the host refused no longer moves focus into the questionnaire when the host later changes `currentKey` itself.
