---
'@flamboyantengineer/ui-components': minor
---

An assistant can say what it does between its steps: the `update-delta` stream event streams those updates as text parts marked `isUpdate`, apart from the answer. `Chat`'s `showUpdates={false}` leaves them out (it draws, copies, quotes and searches none of them, and the steps around them fold into one group) while the messages keep them in place, and `useChatController({ showUpdates })` passes the choice to its chat, also while a reply runs.
