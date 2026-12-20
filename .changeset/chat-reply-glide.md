---
'@flamboyantengineer/ui-components': minor
---

In `scrollMode="anchor"` (an assistant `Chat`'s default), a message sent to an idle chat now glides to the top of the view, speeding up, cruising and slowing to a stop, instead of jumping; reduced motion jumps, and the reader's wheel or touch stops it. Once the reply fills the space below it, the view follows the reply down. Scrolling up trims the kept space, so scrolling back down stops where the conversation ends. New `ChatTranscript` prop `isReplying` (a `Chat` passes its composer's `isPending`): a steer sent while a reply runs leaves the view where it is, while a queued message glides once it goes out. The reference stylesheet no longer leaves an extra gap above the composer while nobody is typing.
