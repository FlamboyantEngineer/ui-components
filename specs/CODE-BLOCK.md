# Code Block

`CodeBlock` shows a block of code to read and reuse, such as a snippet in an answer or a command to run: a header with the block's title or language, a [Copy Button](COPY-BUTTON.md) and an optional Apply action, over the preformatted code, which scrolls sideways unless it wraps on request, with optional line numbers. Highlighting follows [Code Editor](CODE-EDITOR.md)'s contract: the caller's `tokenize` splits the code into typed tokens. A `terminal` block shows commands after a prompt and their output. `createCodeBlockOverride` draws the code blocks of a [Markdown](MARKDOWN.md) document through it ([UIC-MARKDOWN-2.8](MARKDOWN.md#uic-markdown-28---node-overrides)).

## UIC-CODE-BLOCK-1 - Block

### UIC-CODE-BLOCK-1.1 - Header and group

`CodeBlock` shall render a `ui-code-block` root, a `role="group"` named by its header's title (`ui-code-block__title` in `ui-code-block__header`): `title`, or else `language`, or else the provider's `codeBlockTitle` string for the variant (`Code`, `Terminal`). The root publishes `variant` (`code` by default) in `data-variant` and `language` in `data-language`.

Implementation: `src/components/code-block/code-block.tsx`, `src/core/strings/code.ts`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.2 - Code

The code shall render exactly as given, whitespace included, in a `<pre>` (`ui-code-block__code`) around a `<code>`, its text through [Text Match](TEXT-MATCH.md) so a `TextMatchProvider` above marks its query. Long lines do not wrap unless `wrap` asks ([UIC-CODE-BLOCK-1.6](#uic-code-block-16---wrapping)): the `<pre>` scrolls sideways, and scrolls down too when the host stylesheet bounds its height.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-content.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.3 - Keyboard scrolling

While the code is wider or taller than its `<pre>`, so the `<pre>` scrolls (measured after each render, the first with the resize observer's first report where the window has one, so a page that mounts many blocks is laid out once for them all, whenever the `<pre>` resizes, whenever its content changes in the document, such as tokens highlighted asynchronously or their classes and styles, and whenever the document's fonts finish loading), the `<pre>` shall publish `data-overflowing` and join the tab order, so a keyboard reader can reach it and scroll it with the arrow keys, and drop both as soon as it fits again; the block's group names its context. It takes no landmark role, so a transcript of many blocks adds no landmarks. Code that fits adds no tab stop.

Implementation: `src/components/code-block/code-block.tsx`, `src/utils/use-scroll-overflow.ts`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.4 - Highlighting

With `tokenize`, a `code` block shall split its code into tokens that cover it exactly, in order ([UIC-CODE-EDITOR-1.2](CODE-EDITOR.md#uic-code-editor-12---tokens)); each token with a `type` renders in a `ui-code-block__token` span carrying `data-token` with that type, and tokens without one render as plain text. Without `tokenize`, a block whose `language` names one of [Code Editor](CODE-EDITOR.md#uic-code-editor-121---built-in-and-custom-syntax)'s presets, by its name or a common short name and ignoring case, highlights with that preset: `json` (`jsonc`, `json5`), `javascript` (`js`, `jsx`, `mjs`, `cjs`), `typescript` (`ts`, `tsx`, `mts`, `cts`), `html` (`htm`, `xhtml`), `css`, `sql`, `python` (`py`), `java`, `markdown` (`md`), `c` (`h`), `cpp` (`c++`, `cc`, `cxx`, `hpp`, `hh`), `yaml` (`yml`), `xml` (`svg`, `xsl`, `plist`) and `shell` (`sh`, `bash`, `zsh`, `ksh`). Any other language, or none, leaves the code one plain run. `resolveCodeTokenizer` gives the editor's language presets, or a tokenizer for custom syntax rules, in this form. The block tokenizes and draws its code line by line, through the editor's line cache (UIC-CODE-EDITOR-1.2): when the code changes, it tokenizes again only from the line above the change and draws only the lines whose text or tokens changed, so a block that grows while an answer streams costs its new lines, not its whole length (a 1,500-line block takes about the same per chunk as a 300-line one). A custom syntax rule can read far past its own token (a quote whose partner streams in lines later), so with one the block checks the lines against a whole reading of the code on each change and draws those that differ; presets and JSON need no check. A token that spans lines renders as one piece per line, each with its `data-token`.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-languages.ts`, `src/components/code-block/code-block-content.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block.test.tsx`, `src/components/code-block/code-block-streaming.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.5 - Line numbers

With `lineNumbers`, the `<pre>` shall publish `data-line-numbers` and render each line of the code, in either variant, in a `ui-code-block__line` span that holds the line's text and the line break after it, so a stylesheet can lay each line out as a block. Each line starts with an empty `ui-code-block__line-number` span, hidden from assistive technology, whose `data-line-number` carries the line's number, from `firstLineNumber` (1 by default, such as a snippet's first line in its file); the stylesheet draws it (such as with `content: attr(data-line-number)`), so the number never joins the code's text, a selection, a find or Copy. The empty line after a final line break gets no number. The `<pre>` publishes the digit count of the highest number as `--ui-code-block-line-number-digits`, from which the stylesheet sizes the gutter. Tokens that span a line break continue on the next line with their type, and the code's text stays exactly as given. The reference stylesheet keeps the numbers at the start while the code scrolls sideways, and level with their lines while it scrolls down or wraps. Without `lineNumbers` a `code` block renders its tokens as one run.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-content.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block-content.test.ts`, `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.6 - Wrapping

`wrap` (`off` by default, or `soft`) shall publish `data-wrap` on the `<pre>`: `off` keeps each line on one row and scrolls sideways, and `soft` lets the stylesheet wrap long lines, which then neither overflow sideways nor add a tab stop for it. A wrapped numbered line keeps one number, on its first row.

Implementation: `src/components/code-block/code-block.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.7 - Size

`size` (`default` by default, or `sm`) shall publish `data-size` on the root of a data block and of a composed one, shadcn/ui's code block `size`. The reference stylesheet draws a `sm` block with tighter padding and one step smaller type; size changes no behaviour.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-parts.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block.test.tsx`, `src/components/code-block/code-block-parts.test.tsx`

### UIC-CODE-BLOCK-1.8 - Long blocks draw in chunks

A block of more than 100 lines, code or terminal, shall draw its lines in chunks of 50 (past the [automatic virtualization](TABLE.md#uic-table-73---virtualization) threshold): each chunk within a viewport of the view draws its lines in a `ui-code-block__chunk` span, and every other chunk stands in as one `ui-code-block__window` span holding its lines' text and line breaks, so the block's text, a selection, find in page and Copy stay whole while a 5,000-line block mounts 50 lines, not 5,000. A first render, on a server too, draws the first chunk; once mounted, the chunks near the view draw as the reader scrolls, and a chunk the reader leaves stands in again unless it holds focus or an end of the selection. Tokens are read only as far as the drawn chunks reach. Where `IntersectionObserver` is missing every chunk draws. The view is that of the nearest ancestor that scrolls vertically and clips its content, or else the page: a scroller as tall as its content, with no height bound, holds every chunk in its view, so it does not count. The view is chosen again when the rows move to another scroller, as when a layout switch replaces it, and when a scroller starts or stops clipping. A chunk holding an end of a selection that is not collapsed stays drawn as one holding focus does, since standing in replaces its nodes and would move the selection. A run that grows past 100 rows once mounted keeps drawn the chunks that hold as many rows as it had, at most the first two, until the view is first reported, so the rows it drew a moment ago never stand in for a frame, and thousands of rows arriving at once (a text that loads, a long fold that opens) draw no more than that.

Implementation: `src/components/code-block/code-block-content.tsx`, `src/utils/use-chunk-window.ts`
Verification: `src/components/code-block/code-block-streaming.test.tsx`, `src/utils/use-chunk-window.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-1.9 - Code reads left to right

The `<pre>` of a block, code or terminal, shall carry `dir="ltr"`, so on a right-to-left page code keeps its order: brackets, quotes and punctuation stay where they are written, lines start at the left and a long line scrolls from the left edge. The header, its title and actions follow the page.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-parts.tsx`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

## UIC-CODE-BLOCK-2 - Actions

### UIC-CODE-BLOCK-2.1 - Copy

The header's `ui-code-block__actions` shall hold a [Copy Button](COPY-BUTTON.md) (`ui-code-block__copy`) that copies the block's value: the code exactly as given, or for a `terminal` block with command lines, its commands without their prompts, one per line, with each command's continuation lines and the LF or CRLF separator between command lines preserved. It is named by the provider's `codeBlockCopy` string (`Copy code`), or in a terminal block by `codeBlockCopyCommands` with the number of commands, or `codeBlockCopyOutput` when it holds only output. It announces the copy as Copy Button does.

Implementation: `src/components/code-block/code-block.tsx`, `src/core/strings/code.ts`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-2.2 - Apply

With `onApply`, the actions shall start with a small ghost [Button](BUTTON.md) (`ui-code-block__apply`) named by `applyLabel` or else the provider's `codeBlockApply` string (`Apply`); pressing it calls `onApply` with the block's value. Without `onApply` there is no Apply action.

Implementation: `src/components/code-block/code-block.tsx`, `src/core/strings/code.ts`
Verification: `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

## UIC-CODE-BLOCK-3 - Terminal

### UIC-CODE-BLOCK-3.1 - Commands and output

A `terminal` block shall render each line of its code in a `ui-code-block__line` span, joined by its original LF or CRLF line breaks. A line that is the `prompt` (`$` by default), or starts with it and a space, is a command: it publishes `data-kind="command"` and shows the prompt and a space in a `ui-code-block__prompt` span hidden from assistive technology, followed by the command. A line after a command line that ends in a line continuation (an odd number of backslashes) continues that command: it is a command line too, shown as written without a prompt, and counts as part of the command above it; here-documents and open quotes are not followed, so their lines read as output. Every other line is output (`data-kind="output"`), shown as written. `tokenize` does not apply to a terminal block. Whether a command continues is read from the backslashes at its end alone, so a long run of backslashes elsewhere costs nothing.

Implementation: `src/components/code-block/code-block-content.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block-content.test.ts`, `src/components/code-block/code-block.test.tsx`, `e2e/code-block.spec.ts`

## UIC-CODE-BLOCK-4 - Markdown

### UIC-CODE-BLOCK-4.1 - Code block override

`createCodeBlockOverride(options)` shall return a `renderNode` for [Markdown](MARKDOWN.md) that draws every code block node, fenced or indented, as a `CodeBlock` of its text headed by its fence language, and leaves every other node to the default rendering. A `console`, `terminal` or `shell-session` fence is a `terminal` block. A plain-text fence (`text`, `txt`, `plain` or `plaintext`, ignoring case) holds prose rather than code, so its block wraps long lines (`wrap="soft"`); every other block keeps them on one row and scrolls sideways. `tokenizers` maps fence languages to `tokenize` functions, read from its own entries only: a fence language the map does not register, even one an ordinary object inherits (`constructor`, `toString`, `__proto__`), keeps the built-in highlighting of its language ([UIC-CODE-BLOCK-1.4](#uic-code-block-14---highlighting)), which draws an unknown language plain, while an entry the map does register under such a name highlights with it; `onApply` shows Apply on every block and receives the block's value and its fence language (`null` without one); `applyLabel` names it. A streaming `Markdown` shows an unclosed fence through it as a growing block.

Implementation: `src/components/code-block/markdown-code-block.tsx`, `src/components/code-block/code-block-languages.ts`
Verification: `src/components/code-block/markdown-code-block.test.tsx`, `src/components/code-block/markdown-code-languages.test.tsx`, `e2e/code-block.spec.ts`

## UIC-CODE-BLOCK-5 - Integration

### UIC-CODE-BLOCK-5.1 - Hooks and caller attributes

`CodeBlock` shall carry the hooks below, append the caller's `className`, forward caller `data-*` attributes and `id` to its root, and keep its own hook values over caller attributes of the same name.

Implementation: `src/components/code-block/code-block.tsx`
Verification: `src/components/code-block/code-block.test.tsx`

## UIC-CODE-BLOCK-6 - Composed blocks

### UIC-CODE-BLOCK-6.1 - Frame, header and footer

`CodeBlock` without `code` shall compose a block from parts, after shadcn/ui's code block: the same `ui-code-block` root around its children, a `role="group"` named by its `CodeBlockTitle` (whose id is the block's own, so the title takes no `id` prop) unless `aria-label` or `aria-labelledby` names it, publishing `variant` (`code` by default, or `terminal`) as `data-variant` and forwarding its native attributes. `CodeBlockHeader` (`ui-code-block__header`, a `<div>`) holds `CodeBlockTitle` (`ui-code-block__title`, a `<span>`) and `CodeBlockActions` (`ui-code-block__actions`, a `<span>`); `CodeBlockCopyButton` renders a small [Copy Button](COPY-BUTTON.md) (`ui-code-block__copy`) that copies its `value`, named by `label` or the provider's `codeBlockCopy` string; `CodeBlockFooter` (`ui-code-block__footer`, a `<div>`) holds what follows the code, such as a caption. Every part forwards its native attributes and keeps the caller's markup, and the reference stylesheet draws them as it draws a data block, with the footer under a rule.

Implementation: `src/components/code-block/code-block.tsx`, `src/components/code-block/code-block-parts.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block-parts.test.tsx`, `e2e/code-block.spec.ts`

### UIC-CODE-BLOCK-6.2 - Content and lines

`CodeBlockContent` shall render the `ui-code-block__code` `<pre>` around a `<code>` holding its children: text, or one `CodeBlockLine` per line. It publishes `wrap` (`off` by default, or `soft`) as `data-wrap` and scrolls and joins the tab order while it overflows, as a data block's code does ([UIC-CODE-BLOCK-1.3](#uic-code-block-13---keyboard-scrolling), [UIC-CODE-BLOCK-1.6](#uic-code-block-16---wrapping)). `CodeBlockLine` shall render a `ui-code-block__line` that publishes `variant` as `data-variant`: as a `<span>`, whose text an `added` line wraps in an `<ins>` and a `removed` line in a `<del>`, so assistive technology can tell inserted and deleted lines; each line but the last keeps its line break inside it. With `lineNumbers` the `<pre>` publishes `data-line-numbers` and the digit count of the highest number as `--ui-code-block-line-number-digits`, and each `CodeBlockLine` child starts with an empty `ui-code-block__line-number` hidden from assistive technology whose `data-line-number` is its number, counted from `firstLineNumber` (1 by default), as in [UIC-CODE-BLOCK-1.5](#uic-code-block-15---line-numbers). The reference stylesheet draws composed lines as blocks: added lines tinted with the success tone, removed lines with the danger tone, highlighted lines with the accent, and none of them struck through or underlined.

Implementation: `src/components/code-block/code-block-parts.tsx`, `labs/reference/code-block.css`
Verification: `src/components/code-block/code-block-parts.test.tsx`, `e2e/code-block.spec.ts`

## Hooks

| Hook                                 | Kind      | Values                                                           | Description                                                              |
| ------------------------------------ | --------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `ui-code-block`                      | root      | `code-block`                                                     | The group around the header and the code.                                |
| `ui-code-block__header`              | slot      | `code-block-header`                                              | The row of the title and the actions.                                    |
| `ui-code-block__title`               | slot      | `code-block-title`                                               | The title, language or default name that names the block.                |
| `ui-code-block__actions`             | slot      | `code-block-actions`                                             | Holds the Apply action and the Copy button.                              |
| `ui-code-block__apply`               | slot      |                                                                  | The Apply button (also `ui-button`).                                     |
| `ui-code-block__copy`                | slot      | `code-block-copy-button`                                         | The Copy button (also `ui-copy-button`).                                 |
| `ui-code-block__code`                | slot      | `code-block-code`                                                | The `<pre>` holding the code; scrolls sideways.                          |
| `ui-code-block__token`               | slot      |                                                                  | A typed token of highlighted code.                                       |
| `ui-code-block__line`                | slot      | `code-block-line`                                                | A line of a terminal block, or of numbered code.                         |
| `ui-code-block__line-number`         | slot      |                                                                  | A line's empty number, hidden from assistive technology.                 |
| `ui-code-block__prompt`              | slot      |                                                                  | A command line's prompt, hidden from assistive technology.               |
| `ui-code-block__chunk`               | slot      |                                                                  | A drawn chunk of 50 lines of a block over 100 lines.                     |
| `ui-code-block__window`              | slot      |                                                                  | A chunk not drawn yet, standing in as its lines' text.                   |
| `ui-code-block__footer`              | slot      | `code-block-footer`                                              | What follows composed code, such as a caption.                           |
| `data-variant`                       | attribute | `code`, `terminal`, `default`, `added`, `removed`, `highlighted` | The kind of block; on a composed line, how it stands out.                |
| `data-size`                          | attribute | `default`, `sm`                                                  | The block's padding and type size.                                       |
| `data-language`                      | attribute |                                                                  | The block's language.                                                    |
| `data-token`                         | attribute |                                                                  | On a token: its type, from the caller's tokenizer.                       |
| `data-kind`                          | state     | `command`, `output`                                              | On a terminal line: a command after the prompt, or output.               |
| `data-overflowing`                   | state     | `true`                                                           | On the code: it scrolls (wider or taller than its box) and is focusable. |
| `data-wrap`                          | attribute | `off`, `soft`                                                    | On the code: whether long lines scroll or wrap.                          |
| `data-line-numbers`                  | state     | `true`                                                           | On the code: its lines are numbered.                                     |
| `data-line-number`                   | attribute |                                                                  | On a line number: the line's number, from 1.                             |
| `--ui-code-block-line-number-digits` | property  |                                                                  | On numbered code: the digit count of the highest line number.            |
