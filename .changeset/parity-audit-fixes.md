---
'@flamboyantengineer/ui-components': patch
---

Fix four behaviours found by checking rusty-components' fixes: a restored conversation lets the chat controller retry only a failed last message its assistant wrote; a gone seen message is placed by its instant, so offsets and fractions of a second count; a date range preset of zero weeks or months is named `Today`, as the range it stands for; and the PDF viewer reads STEP's P21, STPZ, STEPZ and STPA spellings and gzip-compressed STEP models as models.
