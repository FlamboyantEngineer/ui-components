---
'@flamboyantengineer/ui-components': minor
---

A queued message that waits to steer, because the running reply takes no steers, is marked `isSteer: true` by the chat controller, and its Steer button swaps the send glyph for a spinner named "Waiting to steer" until the message goes out. New provider string `chatSteerWaiting`.
