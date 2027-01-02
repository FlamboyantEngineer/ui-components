# Comment Thread

`CommentThread` is one discussion: the text or other anchor it is about, an opening comment and its replies, resolve and reopen, an error and a composer for the next reply. Each comment is a `CommentThreadReply`: its author with a live time and an edited marker, the body as caller content (plain text, Markdown or rich text rendered by the host), reactions, and a menu with the caller's actions plus Edit in place and Delete after confirmation. The composer is a slot: by default a [Comment Composer](COMMENT-COMPOSER.md), or the host's own. The host owns the comments, their order and persistence; the thread reports what the reader does. A thread with no comments is a new one, whose composer starts the discussion.

## UIC-COMMENT-THREAD-1 - Thread

### UIC-COMMENT-THREAD-1.1 - Comments and anchor

`CommentThread` shall render a `ui-comment-thread` group with an optional header followed by a stable `ui-comment-thread__body` containing the comments, activity, error and composer in that order. The `ui-comment-thread__header` holds the quote, status and header controls when present. The `quote` renders in a `<blockquote>` with the `ui-comment-thread__quote` hook.

The opening comment and replies form an ordered list (`ui-comment-thread__comments`), each in its own `ui-comment-thread__item`. Children of fragments count individually at any depth and keep their keys. A thread without comments, including one with only empty fragments, draws no list.
Use stable React keys for dynamic comments. When a child has no explicit key, its `id` supplies its identity. Children without either use their position. Moving a comment preserves its editor within the same fragment. Replacing a comment with a different ID discards its editor and confirmation.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-list.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-identity.test.tsx`

### UIC-COMMENT-THREAD-1.2 - Default composer

With `reply`, the thread shall render a [Comment Composer](COMMENT-COMPOSER.md) in `ui-comment-thread__composer`. Its required `onSubmit` receives the exact nonblank text. A throw or rejection leaves the draft in place and calls `reply.onSubmitError` when supplied. Otherwise the composer displays the localized failure inline. Without `reply` or `composer` the slot is absent.

`CommentThreadReplyOptions` accepts `persistKey`, `defaultValue`, `onChange`, `minRows`, `actionsOnFocus`, `placeholder`, `label`, `submitLabel` and `deferMentions` from the composer, plus [visibility](#uic-comment-thread-118---composer-on-selection). The label and submit action both default to the provider's `reply`, or to `addComment` and `comment` for a new thread. A built-in reply box with mentions defers its rich editor until activation by default. Set `reply.deferMentions` to `false` to mount it immediately.
An activity update with unchanged reply settings leaves a deferred composer mounted without parsing its draft again.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/core/strings/content.ts`, `src/components/comment-thread/comment-thread-composer.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-drafts.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-updates.test.tsx`, `src/components/comment-thread/comment-thread-identity.test.tsx`

### UIC-COMMENT-THREAD-1.3 - Caller composer

A caller may supply `composer` in place of `reply`. The two props are mutually exclusive. The slot accepts a custom editor such as a [Rich Message Composer](MESSAGE-COMPOSER.md) for attachments or rich text. The host manages its tokens, draws the body in the comment's children and can provide a matching `renderEditor`. For [mentions](#uic-comment-thread-3---mentions) alone, the built-in composer stores the tokens in the text.
The custom slot is a fieldset with a content wrapper. When the editor is hidden by selection, resolution, read-only mode or collapse, the disabled fieldset excludes its controls from parent form validation and submission.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-composer.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-updates.test.tsx`, `src/components/comment-thread/comment-thread-identity.test.tsx`, `e2e/comment-thread-layout.spec.ts`

### UIC-COMMENT-THREAD-1.4 - Resolve and reopen

The resolved state shall follow `isResolved` or start at `defaultResolved`. Releasing control retains the last controlled value. While resolved the root carries `data-resolved`, the header shows a success `Badge` in `ui-comment-thread__status` reading the provider's `resolved` string, and the composer is hidden.

With `onResolvedChange`, the header offers a ghost button in `ui-comment-thread__resolve`, reading `resolve` with the `check` glyph or `reopen` with the `undo` glyph. With `resolveIconOnly` it shows the glyph with the same accessible name and tooltip. Pressing it requests the opposite state. A promise keeps the action pending and blocks repeats until it settles. Uncontrolled state changes only on success. A throw or rejection calls `onResolvedChangeError` when supplied, otherwise the thread shows the provider's `actionFailed` until another attempt or a change of state. An explicit `error` takes precedence.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/use-resolved-state.ts`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-updates.test.tsx`

### UIC-COMMENT-THREAD-1.5 - Long threads

With `visibleReplies`, a thread with more replies than that shall show the opening comment, then a `ui-comment-thread__more` list item holding a ghost `Button` (`ui-comment-thread__show-more`) that reads the provider's `showMoreReplies` string with the number of hidden replies, then the latest `visibleReplies` replies. Pressing it shows every reply and moves focus to the first revealed reply's list item, which takes focus programmatically only. Finite limits are truncated and clamped to zero or greater. Omitting the limit or passing a nonfinite value shows all replies. A keyed comment retains its editor if it becomes the opener. If new replies or a smaller limit would hide a comment being edited, the list reveals all replies and keeps the active editor mounted.
A confirmation or pending save or deletion also keeps its row mounted. With unchanged children, activity updates reuse the list. Rendering a limited window skips the hidden range.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-list.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-drafts.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-updates.test.tsx`, `e2e/comment-thread-interactions.spec.ts`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`

### UIC-COMMENT-THREAD-1.6 - Read-only and selected

With `isReadOnly`, the root shall carry `data-readonly` and the thread shall draw no composer, no resolve button and no comment menus; the comments stay readable. `isSelected`, for the thread whose anchor is current, publishes `data-selected`. The reference stylesheet lifts a selected thread onto the raised surface with the shared shadow and draws a 3 pixel accent bar in the padding at its inline start, 10 pixels short of its top and bottom edges.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-context.ts`, `labs/reference/comment-thread.css`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.7 - Error

A non-empty `error` shall render as an `InlineError` alert in the `ui-comment-thread__error` slot, after the comments and before the composer.

Implementation: `src/components/comment-thread/comment-thread.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.8 - Accessibility, hooks and caller attributes

The root shall be a `role="group"` named by `aria-label` or `aria-labelledby`, else by the provider's `commentThread` string. It shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes and `id`.
When a focused control is hidden or removed, the thread preserves focus on a nearby action, header control, composer or the group itself. Focus already moved elsewhere stays there. The group only receives a temporary tab index for this recovery so ordinary clicks still reach the keyboard navigation of a containing collection. In the reference styles the thread fits narrow containers, wrapping text and allowing wide tables and code blocks to scroll locally.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/use-thread-focus.ts`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `src/components/comment-thread/comment-thread-identity.test.tsx`, `e2e/comment-thread-layout.spec.ts`

### UIC-COMMENT-THREAD-1.9 - Replies outlast a closed thread

Once the thread has drawn its composer, the composer shall stay mounted while the thread is resolved or read-only, its slot carrying `hidden`, so an unsent reply in the default composer, the state of a caller's composer and a pending reply all return when replying is possible again. A resolve or a read-only spell neither submits, clears nor cancels the draft, and a reply sent before it settles as before: once accepted it clears the draft only while the draft is still the text it sent ([UIC-COMMENT-COMPOSER-1.3](COMMENT-COMPOSER.md#uic-comment-composer-13---pending-submits)). Each thread keeps its own draft. A thread that is resolved or read-only from the start draws no composer until replying is possible. Removing the composer configuration or changing the editor's identity ends that lifetime.
A change of `threadKey` resets local state, including the draft, pending actions, expansion and resolution. Without `threadKey`, the DOM `id` identifies the discussion. A caller reusing a surface without either must supply a distinct React key when changing discussions. Persistent storage is addressed separately by `reply.persistKey`. Use a distinct storage key for each independent draft.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-composer.tsx`
Verification: `src/components/comment-thread/comment-thread-drafts.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-identity.test.tsx`, `e2e/comment-thread-layout.spec.ts`

### UIC-COMMENT-THREAD-1.10 - Indented replies

Every reply's list item, and the `ui-comment-thread__more` item, shall publish `data-reply`; the opening comment's does not. With `indentReplies`, the root publishes `data-indent-replies` and the reference stylesheet indents each reply whole (its author, header, body and reactions) and the button for hidden replies from the inline start, so the indent mirrors right to left; replies shown at first, added later or revealed are indented alike, and the opening comment is not.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `labs/reference/comment-thread.css`, `src/components/comment-thread/comment-thread-list.tsx`
Verification: `src/components/comment-thread/comment-thread.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.11 - Icon-only state chips

With `statusIconOnly`, every state chip the header shows (the Resolved chip of UIC-COMMENT-THREAD-1.4) shall show only its glyph (`check` for Resolved) in a success `Badge`, inside `ui-comment-thread__status` publishing `data-icon-only`: an image (`role="img"`) named by the same provider string, focusable, whose tooltip shows that string on hover and keyboard focus, in read-only threads too. It is not a button and does nothing when pressed; `resolveIconOnly` sets the Resolve and Reopen button apart, so either may be icon-only without the other. Without `statusIconOnly`, the chip reads its string as text.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `labs/reference/comment-thread.css`
Verification: `src/components/comment-thread/comment-thread.test.tsx`

### UIC-COMMENT-THREAD-1.12 - Activity rows

With `activity`, the thread shall list each entry after the comments and before the error, in a `ui-comment-thread__activity` list whose `ui-comment-thread__activity-item` items publish the entry's `kind` in `data-kind` (`pending` for a reply being posted, `typing` for someone writing, `error` for a reply that failed) and are keyed by its `key`. A pending or typing row starts with a decorative [Spinner](PROGRESS-BAR.md); each row shows its `label` in `ui-comment-thread__activity-label`, then, with `onCancel`, an extra-small ghost Button reading the provider's `cancel` string (`ui-comment-thread__activity-cancel`) and, with `onRetry`, one reading `retry` (`ui-comment-thread__activity-retry`). A visually hidden `ui-comment-thread__activity-status` with `role="status"` holds the labels, joined by spaces, so each change is announced politely; it is rendered whenever `activity` is given, an empty list included, so the first row is announced too. Without `activity` neither renders. When the focused action disappears, focus moves to an available control in the same row, then to another activity action, the composer or finally the thread group. The group accepts programmatic focus only.

Implementation: `src/components/comment-thread/comment-thread-activity.tsx`, `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/use-thread-focus.ts`
Verification: `src/components/comment-thread/comment-thread-activity.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.13 - Highlighted comment

`highlightedId` shall name the comment, by its element's `id` prop (a `CommentThreadReply`'s `id`), to point the reader at, such as the one a link opened: its `ui-comment-thread__item` publishes `data-highlighted`, a hidden reply behind the show-more button is revealed with the rest, and each time `highlightedId` changes, or the comment it names arrives after it, the item scrolls into view with the nearest alignment, so a thread inside a scrolled panel moves no more than needed. Focus stays where it is. A collapsed thread defers scrolling until its body is visible. Expanding it again with the same target does not repeat the scroll.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-list.tsx`
Verification: `src/components/comment-thread/comment-thread-activity.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-1.14 - Header controls and close

`headerActions` shall be drawn in the header's `ui-comment-thread__header-actions` slot after the resolve button, such as icon-only Accept and Reject for a proposed change. `onClose` shall add an icon-only button named by the provider's `close` string in the `ui-comment-thread__close` slot at the header's end, which calls it, such as for a thread being started. Either one draws the header on its own.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.15 - Header menu

`menuItems` (menu entries, named as on the thread's comments) shall add an icon-only `DropdownMenu` named by the provider's `moreActions` string in the `ui-comment-thread__menu` slot, after the header's controls and before the close button, which calls `onAction` with the chosen entry's `id`. The menu shows while the thread is resolved or read-only too, so a reader can still copy a link. With `firstInMenu`, the opening comment's own menu (its Edit and Delete, then its `menuItems`) moves into this menu ahead of the thread's `menuItems`, and the comment draws no menu of its own; Edit there opens that comment's editor in place, Delete its confirmation ([UIC-COMMENT-THREAD-2.4](#uic-comment-thread-24---deleting)), and its own entries call its `onAction`. An opening comment that offers nothing, or a read-only thread, leaves only the thread's `menuItems`. The combined menu uses the latest labels, availability and callbacks. Each action, including a nested entry, goes to its owner with its original key even when the same key occurs in different menus or matches a built-in action.
If the opening comment changes while its menu is open, the menu closes. Keyboard activation of the old item cannot act on the new opener.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`, `src/components/comment-thread/first-comment-menu.ts`, `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`, `e2e/comment-thread-interactions.spec.ts`, `src/components/comment-thread/comment-thread-identity.test.tsx`

### UIC-COMMENT-THREAD-1.16 - Reopen in the menu

With `resolveInMenu`, a resolved thread that offers Reopen ([UIC-COMMENT-THREAD-1.4](#uic-comment-thread-14---resolve-and-reopen)) shall show it as an entry of the header menu, after the opening comment's entries, instead of the header button. Resolve stays a button while the thread is open; when its press moves it into the menu, focus moves to the header menu's button. When Reopen removes the focused menu trigger, focus moves back to Resolve.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.17 - Author before any comment

`author` (an avatar identity) and `time` shall show, while the thread has no comments, as a `UserIdentity` in the header's `ui-comment-thread__author` slot with the live time (none when `time` is missing), such as the discussion of a proposed change before anyone replies.

Implementation: `src/components/comment-thread/comment-thread-header.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`

### UIC-COMMENT-THREAD-1.18 - Composer on selection

With `reply.visibility` set to `'selected'`, or `composerVisibility="selected"` for a custom editor, the composer slot shall carry `hidden` while `isSelected` is false. The draft stays mounted as in [UIC-COMMENT-THREAD-1.9](#uic-comment-thread-19---replies-outlast-a-closed-thread). The default for either is `'always'`.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-composer.tsx`
Verification: `src/components/comment-thread/comment-thread-header.test.tsx`, `e2e/comment-thread-interactions.spec.ts`, `e2e/comment-thread-layout.spec.ts`

### UIC-COMMENT-THREAD-1.19 - Collapsible thread

The body shall stay mounted when `isCollapsible` changes. With this option enabled the header starts with an [Expand Toggle](EXPAND-TOGGLE.md) (`ui-comment-thread__expand`) beside the quote. Its `aria-expanded` reflects the current state and `aria-controls` names the body. While collapsed the body carries `hidden` and the root publishes `data-collapsed`. Without the option the toggle is absent and the body is visible.

`isExpanded` controls expansion. Otherwise the thread starts at `defaultExpanded` (default `true`). Each change request calls `onExpandedChange`. Pressing the toggle with Enter, Space or a pointer, or clicking the quote with `data-toggles`, requests the other state. Selecting text or using an interactive descendant of the quote leaves expansion alone.

The header remains usable while collapsed. Choosing Edit requests expansion and opens the comment editor only when the body becomes visible. Other header actions leave expansion alone. Selecting a collapsed thread also requests expansion. The reader may then collapse it again.
Clicks in a portal rendered by the quote leave expansion unchanged. A controlled collapse closes body menus and confirmations and returns body focus to Expand. An open editor and its draft remain mounted.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-expansion.tsx`, `src/components/comment-thread/comment-thread-header.tsx`, `src/components/comment-thread/use-thread-focus.ts`
Verification: `src/components/comment-thread/comment-thread-collapse.test.tsx`, `e2e/comment-thread.spec.ts`, `src/components/comment-thread/comment-thread-updates.test.tsx`, `e2e/comment-thread-interactions.spec.ts`, `src/components/comment-thread/comment-thread-header.test.tsx`, `e2e/comment-thread-layout.spec.ts`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`

## UIC-COMMENT-THREAD-2 - Comments

### UIC-COMMENT-THREAD-2.1 - Author, time and body

`CommentThreadReply` shall render a `ui-comment-thread-reply` `<article>` named by the author's display name. Its `ui-comment-thread-reply__header` holds a small `UserIdentity` for `author` (`ui-comment-thread-reply__author`). When the caller provides a `time`, an [Attribution](ATTRIBUTION.md) on the description line shows that time alone (`ui-comment-thread-reply__time`) against `getNow` with `fallbackAfterDays` and `timeZone`. Omitting `time` or passing `null` or `undefined` leaves the time out. With `isEdited`, the description includes the provider's `edited` string in `ui-comment-thread-reply__edited` and the root carries `data-edited`.

The body in `ui-comment-thread-reply__body` shows the caller's children when supplied and otherwise `text`. The `ui-comment-thread-reply__reactions` slot follows it with `reactions`, such as a [Reaction Bar](REACTION-BAR.md). The reference stylesheet aligns the body, reactions, editor and error under the author's name, trims the outer margins of a body the host renders in blocks, and lets the composer fill the thread's width.

The plain and formatted reply shall skip rendering unchanged content when a parent renders again with shallowly equal props. Updated callbacks and context take effect on the next render. Changing a standalone reply's `id` starts a new reply with its own editor and actions.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/formatted/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.2 - Comment menu

When the comment has `menuItems`, `onEdit` or `onDelete`, its header shall end with an icon-only `DropdownMenu` (`ui-comment-thread-reply__actions`) named by the provider's `commentActions` string. It lists Edit (`edit` glyph) with `onEdit`, then Delete (`delete` glyph, `danger` tone) with `onDelete`, then `menuItems`. A caller's item, including one in a section or submenu, calls its comment's `onAction` with the original `id` and type. Caller IDs such as `edit` and `delete` are independent of built-in actions, including when the menu appears in the thread header.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/use-reply-actions.ts`, `src/components/comment-thread/first-comment-menu.ts`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-2.3 - Editing in place

Edit shall replace the body and reactions with an editor in `ui-comment-thread-reply__editor`. The root carries `data-editing` and the menu disables Edit while the editor is open. With `onEdit`, the built-in editor requires the original `text` even when children display the body. It opens a focused `CommentComposer` holding that text, named by the provider's `editComment` string and submitting with `save`. A caller can instead supply `renderEditor` and omit `text`. It receives `defaultValue` (the text when the editor opened, or an empty string), `onSubmit` and `onCancel`.

Submitting calls `onEdit` once with the edited text, preserving leading and trailing whitespace. Both editors ignore another submission while a save is pending. A successful save closes the editor, immediately for a synchronous callback or when its promise resolves. If the reader has changed the built-in editor's draft since submitting, it stays open with those changes for another save. A throw or rejection keeps the editor open with its draft. The editor shows the error's message or the provider's `actionFailed` string as an `InlineError` alert in `ui-comment-thread-reply__error` until the next save. A caller's editor handles the throw or rejection from `onSubmit`.

A comment accepts one save or deletion at a time. Until it settles, both built-in menu actions are disabled and a custom editor cannot submit again. While deleting, the built-in editor is disabled. Changing permissions or closing a control does not release an in-flight operation. Other replies remain independent.

A save that settles inside a hidden React `Activity` shall reconcile when revealed. Success closes the unchanged editor, subsequent edits stay open and failure restores the draft with the error. An editor that was actually closed does not reopen.

Cancel or Escape closes the editor unchanged. Reopening starts from the current `text`. A closed editor's submit and cancel callbacks do nothing, and a pending save can settle only its own editor. When closing leaves focus on the page, focus returns to the menu that opened the editor, including the thread header's menu. Focus elsewhere stays there.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/use-reply-actions.ts`, `src/components/comment-thread/comment-reply-body.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`, `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `e2e/comment-thread.spec.ts`, `e2e/comment-thread-interactions.spec.ts`

### UIC-COMMENT-THREAD-2.4 - Deleting

Delete shall open a danger `Dialog` titled by the provider's `deleteComment` string with the `deleteCommentMessage` message and a `delete` confirm action. Confirming calls `onDelete` and cancelling changes nothing. A promise from `onDelete` keeps the confirm action pending until it settles. The dialog closes on success and stays open with the failure on rejection ([UIC-DIALOG-5.3](DIALOG.md#uic-dialog-53---failed-actions)).

Dismissing a pending confirmation leaves the deletion running. Its menu item stays pending and refuses another request until settlement. A rejection after dismissal goes to `onDeleteError` or shows the localized inline failure as for immediate deletion. A reply with an open confirmation or pending operation stays mounted if another reply would push it past `visibleReplies`.

With `confirmsDelete={false}`, Delete calls `onDelete` immediately. The comment's setting takes precedence over the thread's, defaulting to `true`. While an immediate deletion is pending, Delete shows a pending indicator and refuses another activation, including in the thread header. A throw or rejection goes to `onDeleteError` when supplied. Otherwise the reply shows the provider's `actionFailed` string as an `InlineError` alert in `ui-comment-thread-reply__error` until the next deletion attempt.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/use-reply-actions.ts`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`, `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `e2e/comment-thread.spec.ts`, `e2e/comment-thread-interactions.spec.ts`

### UIC-COMMENT-THREAD-2.5 - Inside a read-only thread

Inside a read-only `CommentThread`, a comment shall draw no menu and never edit. Its reactions are the caller's content: a `ReactionBar` without `onToggle` is read-only too.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/comment-thread-context.ts`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`

### UIC-COMMENT-THREAD-2.6 - Hooks and caller attributes

`CommentThreadReply` shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to its root.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-thread-reply.test.tsx`

### UIC-COMMENT-THREAD-2.7 - Withdrawn actions

When an open editor loses `onEdit` or the thread becomes read-only, the editor shall discard its draft and return to the body without calling `onEdit`. Restoring permission leaves the editor closed. When a comment loses `onDelete`, stops requiring confirmation or becomes read-only, an open delete confirmation shall close without calling `onDelete`. Restoring the previous settings leaves the confirmation closed. Collapsing the thread closes menus and confirmations in its body. The header menu and confirmations opened from it remain available. Focus the editor held returns to the menu button when available. Focus elsewhere stays where it is.

Implementation: `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/use-reply-actions.ts`
Verification: `src/components/comment-thread/comment-thread-reply-mutations.test.tsx`, `src/components/comment-thread/comment-thread-reply-concurrency.test.tsx`, `e2e/comment-thread.spec.ts`

## UIC-COMMENT-THREAD-3 - Mentions

### UIC-COMMENT-THREAD-3.1 - Mentions in the thread

With `mentions` (from `createCommentMentions`, [UIC-COMMENT-COMPOSER-2](COMMENT-COMPOSER.md#uic-comment-composer-2---mentions)), the thread shall pass them to its default composer and the default editor of each comment. Both `reply.onSubmit` and `onEdit` receive stored text with each mention as a token. An edit starts from `text` with those tokens drawn as chips. A comment's own `mentions` take precedence over the thread's. A caller `composer` or `renderEditor` is used as supplied.

The ordinary `CommentThreadReply` shows its `children` when supplied, otherwise its plain `text`. With mentions it draws that text with the chips and styling hooks of [UIC-COMMENT-THREAD-3.2](#uic-comment-thread-32---comment-text), using the effective mention parser. The ordinary reply does not depend on the Markdown renderer.

Implementation: `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/comment-thread-context.ts`, `src/components/comment-thread/comment-reply-body.tsx`, `src/components/comment-thread/plain-comment-text.tsx`, `src/components/comment-thread/comment-thread-composer.tsx`
Verification: `src/components/comment-thread/comment-thread-mentions.test.tsx`, `e2e/comment-thread.spec.ts`, `e2e/comment-thread-interactions.spec.ts`

### UIC-COMMENT-THREAD-3.2 - Comment text

`CommentText` shall render a comment's stored `text` in a `ui-comment-text` `<span>` (a `<div>` for block Markdown): its plain runs as text, and each mention that `parse` finds (by default `parseMentions`, for `@[Name](id)`) as a `ui-comment-text__mention` chip that shows the name, which is what assistive technology reads, and publishes what the mention names in `data-kind` (`person` when the parser gives no `mentionKind`, else `group`, `assistant` or the host's own kind). Tokens inside a code span or after a backslash stay text (UIC-COMMENT-COMPOSER-2.4). With `renderCard`, which receives the mention's `id`, `name` and `kind`, a mention whose card it returns sits in a [Preview Trigger](HOVER-CARD.md), a button named by the person that opens the card. Returning `null`, `undefined`, a boolean or a blank string leaves a plain chip. Numeric zero is content. When a mention at the same position changes kind or id, its open preview closes and releases its state. A name change alone keeps the preview open.

`CommentText` reads the text again only when `text`, `parse` or `format` changes, so a thread that renders again does not parse every comment again. It appends the caller's `className` and forwards caller `data-*` attributes, `id` and `ref`. It needs no rich text peer, so a host shows mentions anywhere it shows comments.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/plain-comment-text.tsx`, `src/components/comment-thread/comment-text-hooks.ts`, `src/components/comment-composer/comment-mentions.ts`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `src/components/comment-thread/comment-text-mentions.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-3.3 - Inline Markdown

`CommentText` shall publish `format` in `data-format`: `plain` (the default) shows the text as written, `markdown` reads block Markdown ([UIC-COMMENT-THREAD-3.4](#uic-comment-thread-34---block-markdown)), and `markdown-inline` reads it as inline [Markdown](MARKDOWN.md) only: emphasis, strong, strikethrough, code spans, links, autolinks, escapes, entities and hard line breaks, while block syntax (headings, lists, quotes) stays text. Mentions are found first, with the same rules for code spans and escapes (UIC-COMMENT-COMPOSER-2.4), and stay chips wherever the Markdown puts them, inside emphasis or a link included; a token inside a code span shows as written. Raw HTML stays text, a link renders through [Link](LINK.md) only for a safe destination (UIC-MARKDOWN-1.12) and otherwise as its text; a mention inside a link's address or title is written there as its token, and the address is checked again with that token in place. An autolink inside a link label keeps its own destination and prevents the enclosing link. An image shows its alt text with any mention tokens written literally, even if its source is rejected. A chip inside a link opens no card, so no button sits inside the link.

Both Markdown modes preserve literal Unicode characters and decoded entities as text. Only parsed mentions become chips. Malformed default tokens and tokens the host parser leaves as text stay literal, without turning into Markdown links. A backslash before a default token quotes it, so `\@[Ana](ana)` reads as literal `@[Ana](ana)` without a link or a chip. Code keeps the backslash. Both modes use the [Markdown nesting limit](MARKUP.md#uic-markup-16---nesting-depth), unwrapping excess levels and keeping their content in order on the server and in the browser.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/comment-thread/comment-text-tokens.ts`, `src/components/markdown/markdown-inlines.ts`, `src/components/markdown/markdown.tsx`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `src/components/comment-thread/comment-text-mentions.test.tsx`, `src/components/comment-thread/comment-text-literal.test.tsx`, `e2e/comment-thread.spec.ts`

### UIC-COMMENT-THREAD-3.4 - Block Markdown

With `format` `markdown`, `CommentText` shall render its root as a `<div>`, since blocks cannot sit in a `<span>`, holding a [Markdown](MARKDOWN.md) document of the text: everything `markdown-inline` reads (UIC-COMMENT-THREAD-3.3), with the same rules for mentions, raw HTML, links and images, plus ordered and unordered lists (nested, and task items as read-only checkboxes), block quotes, fenced and indented code blocks, tables and thematic breaks. A token inside a code block shows as written, and a chip inside a link or a task item's label opens no card. Links and autolinks in a task label show their text without interactive controls. A heading reads as a paragraph of strong text, so a comment adds no heading to the page's outline.

The host parser receives the entire source. A wrapper around `parseMentions` recognizes mentions after a blank line even when the previous paragraph has an unmatched backtick. Markdown matches reference labels by the original text of their tokens, including when a custom parser recognizes the same token in both a label and its definition.

The reference and shadcn/ui stylesheets shall keep wide code blocks and tables within the thread. A code block enters the tab order only while its contents overflow, so keyboard users can scroll it.

Implementation: `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/comment-thread/comment-text-tokens.ts`, `src/components/markdown/markdown.tsx`
Verification: `src/components/comment-thread/comment-text.test.tsx`, `src/components/comment-thread/comment-text-mentions.test.tsx`, `src/components/comment-thread/comment-text-literal.test.tsx`, `e2e/comment-thread.spec.ts`, `e2e/comment-thread-layout.spec.ts`

### UIC-COMMENT-THREAD-3.5 - Formatted replies

`CommentThreadReply` from `@flamboyantengineer/ui-components/comment-thread/formatted` shall draw `text` with `CommentText`, passing `format` (default `plain`) and `renderMentionCard` as its `renderCard`. The body uses the reply's mention parser, then the thread's, then the default token format. The editor starts from the same stored `text`, including any Markdown syntax. Supplying `children` replaces the formatted body and leaves the editor's source unchanged.

Implementation: `src/components/comment-thread/formatted/index.ts`, `src/components/comment-thread/formatted/comment-thread-reply.tsx`, `src/components/comment-thread/comment-text.tsx`
Verification: `src/components/comment-thread/formatted/comment-thread-reply.test.tsx`, `e2e/comment-thread.spec.ts`, `test/package-bundle.test.ts`

### UIC-COMMENT-THREAD-3.6 - Images

With `images` (from `createCommentImages`, or any object with its `resolve`), `CommentText` shall show each image token of the text (UIC-COMMENT-COMPOSER-3.1) in every format, outside code spans, code blocks and escapes, as a `ui-comment-text__image`: the picture `resolve` gives its source, without a referrer and loading lazily (`ui-comment-text__image-picture`), in a ghost `Button` (`ui-comment-text__image-button`) named by `viewImage` with its alt text that opens a [Media Viewer](MEDIA-VIEWER.md) on it, paging through the comment's other pictures; inside a link or a task label, where controls do not nest, the picture alone, named by its alt text. A source `resolve` answers nothing for shows its alt text, else `imageMissing`, with `data-missing`, and loads nothing. An image whose address does not load shows the same and leaves the viewer, until its source resolves to another address. The images of a line holding only images and spaces gather in one `ui-comment-text__images` row, which publishes their `data-count` and replaces the line, its spaces and the line breaks around it, at a cost linear in the length of the text; each publishes `data-placement="block"` and its `data-size` when it has one. An image inside a sentence publishes `data-placement="inline"` and no size, and sits at the text's height. Without `images`, tokens read as written in plain text and as their alt text in Markdown, as before.

`CommentThread` and `CommentThreadReply` take `images` too: the thread's default composer and each comment's default editor take images (UIC-COMMENT-COMPOSER-3.2), and the body of a comment without `children` shows its images, as the formatted reply's `CommentText` does (UIC-COMMENT-THREAD-3.5). A reply's own `images` wins over the thread's.

Implementation: `src/components/comment-thread/comment-text-images.tsx`, `src/components/comment-thread/comment-text-tokens.ts`, `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/comment-thread/plain-comment-text.tsx`, `src/components/comment-thread/comment-thread.tsx`, `src/components/comment-thread/comment-thread-reply.tsx`, `src/components/comment-thread/comment-reply-body.tsx`, `labs/reference/comment-thread.css`
Verification: `src/components/comment-thread/comment-text-images.test.tsx`, `e2e/comment-thread-images.spec.ts`

### UIC-COMMENT-THREAD-3.7 - Math

`CommentText` in either Markdown format shall read `$…$` as inline math and `$$…$$` as display math unless `math` is `false`, and the formatted `CommentThreadReply` shall pass its own `math` and `renderMath` through. Math is found before Markdown, like mentions, so its source is never read as emphasis, links or mentions. An inline span opens on a `$` that a non-space follows and closes on the next `$` that follows a non-space and that no digit follows, so dollar amounts such as `$5 and $10` stay text. A `$` after an odd run of backslashes is escaped and Markdown shows it as `$`. Inline math also ends with its block: it never runs into another list item, heading, quote, fence, table row or table cell (a `|` with whitespace on both sides), so a stray dollar never swallows the Markdown after it. A `$` before a digit opens no math when words follow and no LaTeX command does (`US$5 or CA$`), nor does a `$` before closing punctuation and a space, or before `**` (`**US$**`). Math holds no backtick and no blank line, and is not blank; a code span or code block shows the dollars inside it as written. Finding math shall cost time linear in the length of the text, however many dollars it holds, so a long list of prices never holds up the page.

Each math span is a `ui-comment-text__math` slot that publishes `data-display` (`inline` or `display`) and, while a renderer typesets it, `data-status` (as the [Math Preview](MATH-PREVIEW.md) does). Its source is typeset by `renderMath`, else by the provider's `renderMath` ([UIC-PROVIDER-9.1](PROVIDER.md#uic-provider-91---math-renderer)), and drawn through the Math Preview's MathML allow-list inside a `ui-math-preview` element. Until it typesets, when it does not, and when neither supplies a renderer, the slot shows the source as written, with the dollars, in a `ui-comment-text__math-source` slot; for refused math the slot's `title` holds the renderer's message. With `math` `false`, and always in `plain` text, the dollars stay text. Math typeset once stays: a `renderMath` that is a new function each render keeps the math shown and is not asked again for it, while another `renderMath` of the provider typesets the math shown again and replaces it once it answers, and math that mounts again (a message coming back into a virtual window) draws at once from the last 200 sources its renderer typeset. Source longer than 10,000 characters, the [Math Preview](MATH-PREVIEW.md)'s limit, is never typeset: it shows as written, and its `title` is the provider string `mathTooLong`.

Implementation: `src/components/comment-thread/comment-math-blocks.ts`, `src/utils/math-text.tsx`, `src/components/comment-thread/comment-math.ts`, `src/components/comment-thread/comment-text-tokens.ts`, `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/formatted/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-math.test.ts`, `src/components/comment-thread/comment-text-math.test.tsx`

### UIC-COMMENT-THREAD-3.8 - Links

`CommentText` in either Markdown format shall make each web address written as plain text a link of the same words with `webLinks` ([UIC-MARKDOWN-1.15](MARKDOWN.md#uic-markdown-115---written-web-addresses)), and keep links of the host's own schemes named in `linkSchemes` ([UIC-MARKDOWN-1.16](MARKDOWN.md#uic-markdown-116---links-of-the-hosts-schemes)); every other unsafe link still shows as its text. Mentions and math are found first, so an address never reads inside them. `CommentThread` takes both for its formatted replies, and a formatted `CommentThreadReply` may set its own. Both are off by default; plain text shows as written.

Implementation: `src/components/comment-thread/comment-text-markdown.tsx`, `src/components/comment-thread/comment-text.tsx`, `src/components/comment-thread/comment-thread-context.ts`, `src/components/comment-thread/formatted/comment-thread-reply.tsx`
Verification: `src/components/comment-thread/comment-text-links.test.tsx`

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
| `ui-comment-thread__body`            | slot      |                                        | The stable container for comments, activity, error and composer.                                                                      |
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
| `ui-comment-thread-reply__error`     | slot      |                                        | A failed save or immediate deletion (also `ui-inline-error`).                                                                         |
| `ui-comment-thread-reply__body`      | slot      |                                        | The body.                                                                                                                             |
| `ui-comment-thread-reply__editor`    | slot      |                                        | The editor that replaces the body while editing.                                                                                      |
| `ui-comment-thread-reply__reactions` | slot      |                                        | The reactions under the body.                                                                                                         |
| `data-edited`                        | state     | `true`                                 | The comment changed after it was posted (on the reply).                                                                               |
| `data-editing`                       | state     | `true`                                 | The reader is editing the comment (on the reply).                                                                                     |
| `ui-comment-text`                    | root      |                                        | A comment's text with its mentions (`<span>`, or `<div>` for block Markdown).                                                         |
| `data-format`                        | attribute | `plain`, `markdown-inline`, `markdown` | How the comment's text reads (on `ui-comment-text`).                                                                                  |
| `ui-comment-text__mention`           | slot      |                                        | A mention's chip, showing the person's name.                                                                                          |
| `ui-comment-text__math`              | slot      |                                        | A math span; publishes `data-display` (`inline`, `display`) and, while typeset, `data-status`.                                        |
| `ui-comment-text__math-source`       | slot      |                                        | The math's source as written, while it typesets or when it does not.                                                                  |
| `ui-comment-text__images`            | slot      |                                        | A line of images only: one image or a row.                                                                                            |
| `ui-comment-text__image`             | slot      |                                        | One image, or its alt text when its source is not the host's.                                                                         |
| `ui-comment-text__image-picture`     | slot      |                                        | The image's picture (`<img>`).                                                                                                        |
| `ui-comment-text__image-button`      | slot      |                                        | The button that opens the image in the viewer (also `ui-button`).                                                                     |
| `data-count`                         | attribute |                                        | On `ui-comment-text__images`: how many images the line holds.                                                                         |
| `data-placement`                     | attribute | `block`, `inline`                      | On an image: on a line of images only, or inside text.                                                                                |
| `data-size`                          | attribute | `small`, `medium`, `full`              | On an image on a line of images only: its size word.                                                                                  |
| `data-missing`                       | state     | `true`                                 | On an image: the host does not keep its source.                                                                                       |
| `data-kind`                          | attribute |                                        | On a mention chip: what it names (`person`, `group`, `assistant` or a host kind); on an activity row: `pending`, `typing` or `error`. |
