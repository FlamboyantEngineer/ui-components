---
'@flamboyantengineer/ui-components': minor
---

`Chat`: math in messages is found in linear time, stays inside its list item, table cell or heading, and leaves prices and currency signs as text. Typeset math keeps its drawing when `renderMath` is a new function each render and draws at once when a message mounts again; math over 10,000 characters shows as source. A tool call takes one decision while the host stores it: `onApprove`, `onDeny` and `onAlwaysAllow` may return a promise, and their return type is now `CallbackResult`. A queue change keeps the edits and reorders that still wait. A tool call kind, status, plan step or stream event the library does not know no longer stops the page from drawing. The standard preset leaves out a message that held only an assistant's work, and the controller forgets the arguments of removed tool calls.

`ChatTranscript`: input that stops a glide holds the view where it is, a glide follows older messages loading above it, and a sent message whose temporary id is replaced stays where it was. Every message of a selection stays mounted while a virtualized transcript scrolls, so Copy takes them all. Focus moves to a neighbour when the message that held it is removed, removed messages no longer count as new, and a field in a message, `ToolbarRow` or `ActionRow` uses Tab before the row does.

`MessageComposer`: holding Enter sends once and never sends after picking a mention, copied lines and code blocks paste back as they were, and a compact row shows its labels again once shorter ones fit.

`CommentComposer` and `CommentThread`: image files dropped or pasted before the editor is ready are kept, an image upload keeps the undo history and lets go of its file once stored, an image chosen for one draft never lands in another, and an image that fails to load says so.

`Markdown`: a line of `=` under a list item or quote is text. A link on another host is recognized as external in every spelling of its address.

`MiniApp`: a mini-app below the fold has its height before the reader scrolls to it, and saved state keeps a `__proto__` key.
