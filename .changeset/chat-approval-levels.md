---
'@flamboyantengineer/ui-components': minor
---

Add `ChatApprovalPicker`, a composer control for how much an assistant may do without asking, and `approvalLevels` on `useChatController`: the chat's composer shows the levels, the send context carries the level in force, and a level with `autoApproves` approves the assistant's tool calls without asking. A level the host makes unavailable approves nothing on its own.
