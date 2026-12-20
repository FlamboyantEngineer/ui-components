---
'@flamboyantengineer/ui-components': minor
---

Chat messages typeset math: Markdown text parts read `$…$` as inline math and `$$…$$` as display math, typeset by the new `renderMath` prop or the provider's `renderMath`, with the comments' dollar rules. On by default; `math={false}` on `ChatParts` or `Chat` keeps the dollars as text. New hooks `ui-chat-parts__math` and `ui-chat-parts__math-source`.
