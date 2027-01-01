---
'@flamboyantengineer/ui-components': minor
---

Chat: a Session info button (the circled i) among the composer's end controls shows the providers and models that answered, the model's work time and the input, thinking and output tokens. `useChatController({ showSessionInfo: true })` keeps these details from the new `model` and `tokens` stream events and times the replies itself; `sessionInfo` and `setSessionInfo` read and restore them.
