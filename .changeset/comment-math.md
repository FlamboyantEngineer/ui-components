---
'@flamboyantengineer/ui-components': minor
---

`CommentText` in the Markdown formats reads `$…$` as inline math and `$$…$$` as display math, on by default (`math={false}` keeps the dollars as text; `plain` text never reads math). Dollar amounts such as `$5 and $10`, escaped `\$` and code keep their dollars, and math that does not typeset shows as written. The math is typeset by `renderMath`, or by the new `UiProvider` `renderMath`, set once for the whole app (for example `renderKatexMath` from the `math-preview` entry); without either it shows as its source, so the `comment-thread` entry still never imports KaTeX. `MathPreview` and `MathField` also use the provider's renderer before KaTeX. The formatted `CommentThreadReply` passes `math` and `renderMath` through, and the core entry exports `useMathRenderer` and the `MathRenderer` types.
