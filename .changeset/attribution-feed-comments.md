---
'@flamboyantengineer/ui-components': minor
---

`CommentThreadReply` renders its time through `Attribution`, so a fix to how attributions read reaches every comment. It takes `getNow`, `fallbackAfterDays` and `timeZone`, so its times can be frozen in tests and read against a hydration-stable clock. `Attribution` takes `timeZone`. The `ui-comment-thread-reply__time` hook now sits on the `ui-attribution` span around the `<time>`, and a time alone starts capitalized (`Yesterday`).
