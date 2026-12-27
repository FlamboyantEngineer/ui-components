---
'@flamboyantengineer/ui-components': minor
---

Chat controller steers: `sendNow` and `steer` take `{ prepare }`, which readies the exact message and its complete files just before it goes into a running reply whose host takes steers, and can refuse it by throwing. A refused message is kept (a new one first in the queue, a queued one in its place) and the error reaches the caller. Answering or dismissing a question card in a running reply that takes steers now hands the steer handler the answered card at once, as a steer that joins no transcript, instead of continuing the reply after it ends.
