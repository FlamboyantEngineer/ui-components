# Comment Thread

`CommentThread` is one discussion: the text or other anchor it is about, an opening comment and its replies, resolve and reopen, an error and a composer for the next reply. Each comment is a `CommentThreadReply`: its author with a live time and an edited marker, the body as caller content (plain text, Markdown or rich text rendered by the host), reactions, and a menu with the caller's actions plus Edit in place and Delete after confirmation. The composer is a slot: by default a [Comment Composer](COMMENT-COMPOSER.md), or the host's own. The host owns the comments, their order and persistence; the thread reports what the reader does. A thread with no comments is a new one, whose composer starts the discussion.

## UIC-COMMENT-THREAD-1 - Thread

### UIC-COMMENT-THREAD-1.1 - Comments and anchor

`CommentThread` shall render a `ui-comment-thread` element holding, in order: a `ui-comment-thread__header` when it has a quote, a resolved badge, a resolve button or one of the header parts of [UIC-COMMENT-THREAD-1.14](#uic-comment-thread-114---header-controls-and-close) to [1.17](#uic-comment-thread-117---author-before-any-comment); the comments; the error; and the composer. `quote` renders in a `<blockquote>` in the `ui-comment-thread__quote` slot. The children, the opening comment first, render as an ordered list (`ui-comment-thread__comments`), each child in a `ui-comment-thread__item` list item; the children of a fragment, at any depth, count as children of their own, each keeping its identity, and a thread without children, or with only empty fragments, draws no list.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-drafts.test.tsx`, `src/utils/flatten-children.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.2 - Default composer

With `onReply`, the thread shall end with a `CommentComposer` in the `ui-comment-thread__composer` slot whose submitted text goes to `onReply`, with the composer's pending and failure behaviour ([UIC-COMMENT-COMPOSER-1.3](COMMENT-COMPOSER.md#uic-comment-composer-13---pending-submits)); a throw or a rejection from `onReply` keeps the reply and goes to `onReplyError`, which the thread hands to the composer as its `onSubmitError` (without it the error is rethrown). The default editor of a comment shows a failed save under itself and keeps its text. It is named and submits with the provider's `reply` string, or, in a thread without comments, is named by `addComment` and submits with `comment`. Without `onReply` or `composer` there is no composer slot.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/core/strings/content.ts`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-drafts.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.3 - Caller composer

`composer` shall render in the composer slot in place of the default composer, so a host can reply with attachments or rich text. The [Rich Message Composer](MESSAGE-COMPOSER.md) fits there and in `renderEditor` (UIC-COMMENT-THREAD-2.3): `@` inserts a mention pill and its emoji button inserts at the caret. The thread and its comments carry plain text, so such a host keeps each message's tokens beside its text, starts an edit from them, and draws them in the comment's children, for example through [Chat Parts](CHAT.md). Mentions alone need no caller composer: they travel in the text ([UIC-COMMENT-THREAD-3](#uic-comment-thread-3---mentions)).

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.4 - Resolve and reopen

The resolved state shall be controlled by `isResolved` or start at `defaultResolved`. While resolved, the root carries `data-resolved`, the header shows a success `Badge` in `ui-comment-thread__status` reading the provider's `resolved` string, and the composer is hidden: replying needs the thread reopened ([UIC-COMMENT-THREAD-1.9](#uic-comment-thread-19---replies-outlast-a-closed-thread)). With `onResolvedChange`, the header has a ghost `Button` in `ui-comment-thread__resolve`, reading `resolve` with the `check` glyph, or `reopen` with the `undo` glyph while resolved, that flips the state and reports it. When `onResolvedChange` returns a promise, the button is pending (UIC-BUTTON pending state: a spinner, `data-pending`, presses ignored) until it settles: the state flips once it resolves and stays on a rejection. A throw or a rejected promise goes to `onResolvedChangeError`, and is rethrown without it, as every failed host callback is; the host shows it through `error`. With `resolveIconOnly`, the button shows only its glyph, named by the same string, which its tooltip shows on hover and keyboard focus (UIC-BUTTON-1.9); it flips and reports the state as before.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/use-resolved-state.ts`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.5 - Long threads

With `visibleReplies`, a thread with more replies than that shall show the opening comment, then a `ui-comment-thread__more` list item holding a ghost `Button` (`ui-comment-thread__show-more`) that reads the provider's `showMoreReplies` string with the number of hidden replies, then the latest `visibleReplies` replies. Pressing it shows every reply and moves focus to the first revealed reply's list item, which takes focus programmatically only.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-drafts.test.tsx`, `src/utils/flatten-children.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.6 - Read-only and selected

With `isReadOnly`, the root shall carry `data-readonly` and the thread shall draw no composer, no resolve button and no comment menus; the comments stay readable. `isSelected`, for the thread whose anchor is current, publishes `data-selected`.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-context.ts`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-reply.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.7 - Error

A non-empty `error` shall render as an `InlineError` alert in the `ui-comment-thread__error` slot, after the comments and before the composer.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.8 - Accessibility, hooks and caller attributes

The root shall be a `role="group"` named by `aria-label` or `aria-labelledby`, else by the provider's `commentThread` string. It shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id`.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.9 - Replies outlast a closed thread

Once the thread has drawn its composer, the composer shall stay mounted while the thread is resolved or read-only, its slot carrying `hidden`, so an unsent reply in the default composer, the state of a caller's composer and a pending reply all return when replying is possible again. A resolve or a read-only spell neither submits, clears nor cancels the draft, and a reply sent before it settles as before: once accepted it clears the draft only while the draft is still the text it sent ([UIC-COMMENT-COMPOSER-1.3](COMMENT-COMPOSER.md#uic-comment-composer-13---pending-submits)). Each thread keeps its own draft. A thread that is resolved or read-only from the start draws no composer until replying is possible.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread-drafts.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.10 - Indented replies

Every reply's list item, and the `ui-comment-thread__more` item, shall publish `data-reply`; the opening comment's does not. With `indentReplies`, the root publishes `data-indent-replies` and the reference stylesheet indents each reply whole (its author, header, body and reactions) and the button for hidden replies from the inline start, so the indent mirrors right to left; replies shown at first, added later or revealed are indented alike, and the opening comment is not.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `labs/reference/comment-thread.css`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.11 - Icon-only state chips

With `statusIconOnly`, every state chip the header shows (the Resolved chip of UIC-COMMENT-THREAD-1.4) shall show only its glyph (`check` for Resolved) in a success `Badge`, inside `ui-comment-thread__status` publishing `data-icon-only`: an image (`role="img"`) named by the same provider string, focusable, whose tooltip shows that string on hover and keyboard focus, in read-only threads too. It is not a button and does nothing when pressed; `resolveIconOnly` sets the Resolve and Reopen button apart, so either may be icon-only without the other. Without `statusIconOnly`, the chip reads its string as text.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `labs/reference/comment-thread.css`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.12 - Activity rows

With `activity`, the thread shall list each entry after the comments and before the error, in a `ui-comment-thread__activity` list whose `ui-comment-thread__activity-item` items publish the entry's `kind` in `data-kind` (`pending` for a reply being posted, `typing` for someone writing, `error` for a reply that failed) and are keyed by its `key`. A pending or typing row starts with a decorative [Spinner](PROGRESS-BAR.md); each row shows its `label` in `ui-comment-thread__activity-label`, then, with `onCancel`, an extra-small ghost Button reading the provider's `cancel` string (`ui-comment-thread__activity-cancel`) and, with `onRetry`, one reading `retry` (`ui-comment-thread__activity-retry`). A visually hidden `ui-comment-thread__activity-status` with `role="status"` holds the labels, joined by spaces, so each change is announced politely; it is rendered whenever `activity` is given, an empty list included, so the first row is announced too. Without `activity` neither renders.

Implementation: `src/components/comment-thread/comment-thread-activity.tsx`, `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread-activity.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.13 - Highlighted comment

`highlightedId` shall name the comment, by its element's `id` prop (a `CommentThreadReply`'s `id`), to point the reader at, such as the one a link opened: its `ui-comment-thread__item` publishes `data-highlighted`, a hidden reply behind the show-more button is revealed with the rest, and each time `highlightedId` changes, or the comment it names arrives after it, the item scrolls into view with the nearest alignment, so a thread inside a scrolled panel moves no more than needed. Focus stays where it is.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread-activity.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.14 - Header controls and close

`headerActions` shall be drawn in the header's `ui-comment-thread__header-actions` slot after the resolve button, such as icon-only Accept and Reject for a proposed change. `onClose` shall add an icon-only button named by the provider's `close` string in the `ui-comment-thread__close` slot at the header's end, which calls it, such as for a thread being started. Either one draws the header on its own.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.15 - Header menu

`menuItems` (menu entries, named as on the thread's comments) shall add an icon-only `DropdownMenu` named by the provider's `moreActions` string in the `ui-comment-thread__menu` slot, after the header's controls and before the close button, which calls `onAction` with the chosen entry's `id`. The menu shows while the thread is resolved or read-only too, so a reader can still copy a link. With `firstInMenu`, the opening comment's own menu (its Edit and Delete, then its `menuItems`) moves into this menu ahead of the thread's `menuItems`, and the comment draws no menu of its own; Edit there opens that comment's editor in place, Delete its confirmation ([UIC-COMMENT-THREAD-2.4](#uic-comment-thread-24---deleting)), and its own entries call its `onAction`. An opening comment that offers nothing, or a read-only thread, leaves only the thread's `menuItems`. Keys the opening comment offers go to it before `onAction`.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`, `src/components/comment-thread/first-comment-menu.ts`, `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.16 - Reopen in the menu

With `resolveInMenu`, a resolved thread that offers Reopen ([UIC-COMMENT-THREAD-1.4](#uic-comment-thread-14---resolve-and-reopen)) shall show it as an entry of the header menu, after the opening comment's entries, instead of the header button. Resolve stays a button while the thread is open; when its press moves it into the menu, focus moves to the header menu's button.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.17 - Author before any comment

`author` (an avatar identity) and `time` shall show, while the thread has no comments, as a `UserIdentity` in the header's `ui-comment-thread__author` slot with the live time (none when `time` is missing), such as the discussion of a proposed change before anyone replies.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.18 - Composer on selection

With `composerOnSelect`, the composer slot shall carry `hidden` while `isSelected` is false, staying mounted with its draft as in [UIC-COMMENT-THREAD-1.9](#uic-comment-thread-19---replies-outlast-a-closed-thread).

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.19 - Collapsible thread

With `isCollapsible`, the thread shall be collapsible as a whole; without it the thread draws as before, with no toggle and no body element. Whether it is expanded is controlled by `isExpanded`, or held from `defaultExpanded` (`true` by default), and each request to change it calls `onExpandedChange` with the requested state. The header shall start with an [Expand Toggle](EXPAND-TOGGLE.md) (`ui-comment-thread__expand`) beside the quote, carrying `aria-expanded` and an `aria-controls` that names the body; Enter or Space on it, or a press, expands or collapses the thread. A click on the quote (which then publishes `data-toggles`) does the same, except a click on a link or another control inside it, which does what that control does, or a click that ends a text selection in it. The opening comment, the replies, the activity, the error and the composer render inside a `ui-comment-thread__body` element with that `id`, which carries `hidden` while the thread is collapsed and stays mounted, so an unsent draft and a pending reply outlast a collapse ([UIC-COMMENT-THREAD-1.9](#uic-comment-thread-19---replies-outlast-a-closed-thread)). The root publishes `data-collapsed` while collapsed. The header stays visible, and its resolve, reopen, caller controls, menu and close keep working and change nothing about the expansion. When `isSelected` turns true on a collapsed thread, such as when the host selects its marker, the thread shall ask to expand: an uncontrolled thread expands, and a controlled one calls `onExpandedChange(true)`; the reader can collapse a selected thread again.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-expansion.tsx`, `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-collapse.test.tsx`, `e2e/comment-thread.spec.ts`

## UIC-COMMENT-THREAD-2 - Comments

### UIC-COMMENT-THREAD-2.1 - Author, time and body

`CommentThreadReply` shall render a `ui-comment-thread-reply` `<article>` whose `ui-comment-thread-reply__header` holds a small `UserIdentity` of `author` (`ui-comment-thread-reply__author`) with, on its description line, an [Attribution](ATTRIBUTION.md) of `time` alone (`ui-comment-thread-reply__time`) read against `getNow` with `fallbackAfterDays` and `timeZone`, and no time at all when `time` is missing (`null` or `undefined`), such as for a proposed change's own post, and, with `isEdited`, the provider's `edited` string in `ui-comment-thread-reply__edited` and `data-edited` on the root. The body follows in `ui-comment-thread-reply__body`: the children as the caller renders them, else `text`. `reactions`, such as a [Reaction Bar](REACTION-BAR.md), render after it in `ui-comment-thread-reply__reactions`. The article is named by the author's display name. The reference stylesheet indents the body, the reactions, an editor and its error past the small avatar, so their text lines up under the author's name, trims the outer margins of a body the host renders in blocks, and lets the composer fill the thread's width.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.2 - Comment menu

When the comment has `menuItems`, `onEdit` or `onDelete`, its header shall end with an icon-only `DropdownMenu` (`ui-comment-thread-reply__actions`) named by the provider's `commentActions` string, listing Edit (`edit` glyph) with `onEdit`, then Delete (`delete` glyph, `danger` tone) with `onDelete`, then `menuItems`, so a caller's Copy link comes last. Choosing a caller entry calls `onAction` with its `id`; the built-in actions use the ids `edit` and `delete`.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.3 - Editing in place

Edit shall replace the body and the reactions with an editor in `ui-comment-thread-reply__editor`, the root carrying `data-editing`: by default a focused `CommentComposer` holding `text`, named by the provider's `editComment` string and submitting with `save`; or what `renderEditor` returns, given `defaultValue`, `onSubmit` and `onCancel`. Submitting calls `onEdit` with the text and closes the editor once it succeeds: at once when `onEdit` returns, or once its promise resolves, the editor staying open meanwhile (the default editor pending and refusing a second save). When `onEdit` throws or its promise rejects, the editor stays open with the edited text and shows the error's message, or the provider's `actionFailed` string, as an `InlineError` alert in `ui-comment-thread-reply__error` until the next save; `onSubmit` then throws or rejects, so the editor keeps its text, and a caller editor handles that rejection as `CommentComposer` does. A save settles only the editor it came from: one that has closed, or ended and opened again, is not reopened or closed by it. Cancelling (Cancel or Escape) closes the editor unchanged. When the closing editor takes the focus with it, the focus returns to the comment menu button.

Repeated edit, save and cancel sessions shall keep the reply's React lifecycle intact, and reopening the editor starts from the current `text`, discarding an earlier cancelled draft.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.4 - Deleting

Delete shall open a danger `Dialog` titled by the provider's `deleteComment` string with the `deleteCommentMessage` message and a `delete` confirm action; confirming calls `onDelete`, and cancelling changes nothing. A promise `onDelete` returns keeps the confirm action pending until it settles; the dialog closes once it resolves and stays open with the failure when it rejects ([UIC-DIALOG-5.3](DIALOG.md#uic-dialog-53---failed-actions)).

With `confirmsDelete={false}` on the comment, or on its `CommentThread` (the comment's own prop wins; both default to `true`), Delete shall call `onDelete` at once without the dialog; a throw or a rejected promise goes to `onDeleteError`, and is rethrown without it.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.5 - Inside a read-only thread

Inside a read-only `CommentThread`, a comment shall draw no menu and never edit. Its reactions are the caller's content: a `ReactionBar` without `onToggle` is read-only too.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/comment-thread-context.ts`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`

### UIC-COMMENT-THREAD-2.6 - Hooks and caller attributes

`CommentThreadReply` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to its root.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`

### UIC-COMMENT-THREAD-2.7 - Withdrawn actions

When a comment loses `onEdit`, or its thread turns read-only, while its editor is open, the editor shall end with its draft, without calling `onEdit`, and the body returns; the editor does not come back when the permission does. When a comment loses `onDelete` while its confirmation is open, the confirmation shall close without calling `onDelete`, and does not come back when `onDelete` does. Focus the ended editor held returns to the comment menu button when there is one; focus elsewhere stays where it is.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `e2e/comment-thread.spec.ts`

## UIC-COMMENT-THREAD-3 - Mentions

### UIC-COMMENT-THREAD-3.1 - Mentions in the thread

With `mentions` (from `createCommentMentions`, [UIC-COMMENT-COMPOSER-2](COMMENT-COMPOSER.md#uic-comment-composer-2---mentions)), the thread shall pass them to its default composer and, through its comments, to each comment's default editor, so `@` mentions people in a reply and an edit starts from the comment's `text` with its mentions as chips; `onReply` and `onEdit` receive the text with each mention as its token. A comment without `children` shows its `text` as a `CommentText` with the mentions' `parse` ([UIC-COMMENT-THREAD-3.2](#uic-comment-thread-32---comment-text)). `CommentThreadReply` takes its own `mentions` too, which win over the thread's; without either, its body is the plain `text`. A caller `composer` or `renderEditor` is used as it is.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/comment-thread-context.ts`
Verification: `src/components/comment-thread/comment-thread-mentions.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-3.2 - Comment text

`CommentText` shall render a comment's stored `text` in a `ui-comment-text` `<span>` (a `<div>` for block Markdown): its plain runs as text, and each mention that `parse` finds (by default `parseMentions`, for `@[Name](id)`) as a `ui-comment-text__mention` chip that shows the name, which is what assistive technology reads, and publishes what the mention names in `data-kind` (`person` when the parser gives no `mentionKind`, else `group`, `assistant` or the host's own kind). Tokens inside a code span or after a backslash stay text (UIC-COMMENT-COMPOSER-2.4). With `renderCard`, which receives the mention's `id`, `name` and `kind`, a mention whose card it returns sits in a [Preview Trigger](HOVER-CARD.md), a button named by the person that opens the card; a mention it returns nothing for stays a plain chip. It reads the text again only when `text`, `parse` or `format` changes, so a thread that renders again does not parse every comment again. It appends the caller's `className` and forwards caller `data-*` attributes, `id` and `ref`. It needs no rich text peer, so a host shows mentions anywhere it shows comments.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-composer/comment-mentions.ts`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-3.3 - Inline Markdown

`CommentText` shall publish `format` in `data-format`: `plain` (the default) shows the text as written, `markdown` reads block Markdown ([UIC-COMMENT-THREAD-3.4](#uic-comment-thread-34---block-markdown)), and `markdown-inline` reads it as inline [Markdown](MARKDOWN.md) only: emphasis, strong, strikethrough, code spans, links, autolinks, escapes, entities and hard line breaks, while block syntax (headings, lists, quotes) stays text. Mentions are found first, with the same rules for code spans and escapes (UIC-COMMENT-COMPOSER-2.4), and stay chips wherever the Markdown puts them, inside emphasis or a link included; a token inside a code span shows as written. Raw HTML stays text, a link renders through [Link](LINK.md) only for a safe destination (UIC-MARKDOWN-1.12) and otherwise as its text; a mention inside a link's address or title is written there as its token, and the address is checked again with that token in place. An image shows as its alt text. A chip inside a link opens no card, so no button sits inside the link.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/markdown/markdown-inlines.ts`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-3.4 - Block Markdown

With `format` `markdown`, `CommentText` shall render its root as a `<div>`, since blocks cannot sit in a `<span>`, holding a [Markdown](MARKDOWN.md) document of the text: everything `markdown-inline` reads (UIC-COMMENT-THREAD-3.3), with the same rules for mentions, raw HTML, links and images, plus ordered and unordered lists (nested, and task items as read-only checkboxes), block quotes, fenced and indented code blocks, tables and thematic breaks. A token inside a code block shows as written, and a chip inside a link or a task item's label opens no card. A heading reads as a paragraph of strong text, so a comment adds no heading to the page's outline.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/comment-text-blocks.tsx`, `src/components/markdown/markdown.tsx`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `e2e/comment-thread.spec.ts`

## Hooks

| Hook                                 | Kind      | Values                                 | Description                                                                                                                           |
| ------------------------------------ | --------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-comment-thread`                  | root      |                                        | The `role="group"` thread.                                                                                                            |
| `ui-comment-thread__header`          | slot      |                                        | The author, the quote, the resolved badge, the resolve button, the caller's controls, the menu and the close button.                  |
| `ui-comment-thread__author`          | slot      |                                        | The author of a thread with no comments yet (also `ui-user-identity`).                                                                |
| `ui-comment-thread__expand`          | slot      |                                        | A collapsible thread's toggle (also `ui-expand-toggle`).                                                                              |
| `ui-comment-thread__quote`           | slot      |                                        | The quoted anchor (`<blockquote>`).                                                                                                   |
| `ui-comment-thread__status`          | slot      |                                        | The resolved badge (also `ui-badge`), or the icon-only chip's image that holds it.                                                    |
| `ui-comment-thread__resolve`         | slot      |                                        | The resolve or reopen button (also `ui-button`).                                                                                      |
| `ui-comment-thread__header-actions`  | slot      |                                        | The caller's `headerActions`.                                                                                                         |
| `ui-comment-thread__menu`            | slot      |                                        | The header menu button (also `ui-dropdown-menu`).                                                                                     |
| `ui-comment-thread__close`           | slot      |                                        | The close button (also `ui-button`).                                                                                                  |
| `ui-comment-thread__comments`        | slot      |                                        | The ordered list of comments.                                                                                                         |
| `ui-comment-thread__item`            | slot      |                                        | One comment's list item.                                                                                                              |
| `ui-comment-thread__more`            | slot      |                                        | The list item holding the button that reveals hidden replies.                                                                         |
| `ui-comment-thread__show-more`       | slot      |                                        | That button (also `ui-button`).                                                                                                       |
| `ui-comment-thread__activity`        | slot      |                                        | The list of activity rows after the comments.                                                                                         |
| `ui-comment-thread__activity-item`   | slot      |                                        | One activity row.                                                                                                                     |
| `ui-comment-thread__activity-label`  | slot      |                                        | The row's label.                                                                                                                      |
| `ui-comment-thread__activity-cancel` | slot      |                                        | The row's Cancel button (also `ui-button`).                                                                                           |
| `ui-comment-thread__activity-retry`  | slot      |                                        | The row's Retry button (also `ui-button`).                                                                                            |
| `ui-comment-thread__activity-status` | slot      |                                        | The polite live region reading the rows' labels (also `ui-visually-hidden`).                                                          |
| `ui-comment-thread__error`           | slot      |                                        | The error (also `ui-inline-error`).                                                                                                   |
| `ui-comment-thread__composer`        | slot      |                                        | The composer: the default `CommentComposer` or the caller's.                                                                          |
| `ui-comment-thread__body`            | slot      |                                        | A collapsible thread's comments, activity, error and composer.                                                                        |
| `data-resolved`                      | state     | `true`                                 | The discussion is closed.                                                                                                             |
| `data-readonly`                      | state     | `true`                                 | The thread refuses changes.                                                                                                           |
| `data-selected`                      | state     | `true`                                 | The thread is the current one.                                                                                                        |
| `data-reply`                         | state     | `true`                                 | On a reply's list item and the hidden replies' item.                                                                                  |
| `data-collapsed`                     | state     | `true`                                 | A collapsible thread shows only its header.                                                                                           |
| `data-toggles`                       | state     | `true`                                 | On a collapsible thread's quote: a click toggles the thread.                                                                          |
| `data-indent-replies`                | attribute | `true`                                 | `indentReplies`: every reply is indented.                                                                                             |
| `data-icon-only`                     | attribute | `true`                                 | On `ui-comment-thread__status`: `statusIconOnly`.                                                                                     |
| `data-highlighted`                   | state     | `true`                                 | On `ui-comment-thread__item`: the comment `highlightedId` names.                                                                      |
| `ui-comment-thread-reply`            | root      |                                        | One comment (`<article>`).                                                                                                            |
| `ui-comment-thread-reply__header`    | slot      |                                        | The author and the menu.                                                                                                              |
| `ui-comment-thread-reply__author`    | slot      |                                        | The author (also `ui-user-identity`).                                                                                                 |
| `ui-comment-thread-reply__time`      | slot      |                                        | When it was posted (also `ui-attribution`).                                                                                           |
| `ui-comment-thread-reply__edited`    | slot      |                                        | The edited marker.                                                                                                                    |
| `ui-comment-thread-reply__actions`   | slot      |                                        | The comment menu button (also `ui-dropdown-menu`).                                                                                    |
| `ui-comment-thread-reply__error`     | slot      |                                        | Why the last save of the editor failed (also `ui-inline-error`).                                                                      |
| `ui-comment-thread-reply__body`      | slot      |                                        | The body.                                                                                                                             |
| `ui-comment-thread-reply__editor`    | slot      |                                        | The editor that replaces the body while editing.                                                                                      |
| `ui-comment-thread-reply__reactions` | slot      |                                        | The reactions under the body.                                                                                                         |
| `data-edited`                        | state     | `true`                                 | The comment changed after it was posted (on the reply).                                                                               |
| `data-editing`                       | state     | `true`                                 | The reader is editing the comment (on the reply).                                                                                     |
| `ui-comment-text`                    | root      |                                        | A comment's text with its mentions (`<span>`, or `<div>` for block Markdown).                                                         |
| `data-format`                        | attribute | `plain`, `markdown-inline`, `markdown` | How the comment's text reads (on `ui-comment-text`).                                                                                  |
| `ui-comment-text__mention`           | slot      |                                        | A mention's chip, showing the person's name.                                                                                          |
| `data-kind`                          | attribute |                                        | On a mention chip: what it names (`person`, `group`, `assistant` or a host kind); on an activity row: `pending`, `typing` or `error`. |
