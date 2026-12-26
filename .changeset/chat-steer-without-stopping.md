---
'@flamboyantengineer/ui-components': minor
---

Chat: a steer (Steer on a queued message, Send now, and Steer automatically) no longer stops the running reply. The send context gains `onSteer(handler)`: with a handler, the controller inserts the reader's message into the running reply, marked `isSteer`, hands it to the handler and streams the rest of the reply into a new message after it, while earlier tool calls and reasoning go on where they are. Without a handler, the steer waits first in the queue and goes out as soon as the reply finishes. `ChatMessageData.isSteer` and `ChatMessage`'s `isSteer` keep the transcript's view still for such a message. A group of steps whose tool call runs stays running in a message that no longer streams, so a command still at work in a steered reply never reads as a step not done.
