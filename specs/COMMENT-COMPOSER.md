# Comment Composer

`CommentComposer` is a plain-text box for writing a comment: a multi-line [Text Field](TEXT-FIELD.md) with submit and cancel buttons. It is the default composer of a [Comment Thread](COMMENT-THREAD.md) and the default editor of its comments. With `mentions`, `@` picks people from the host's search and they stay in the text as tokens. With `images`, pasted, dropped and chosen images are stored through the host and stay in the text as Markdown image tokens, anywhere in it; people and agents write the same tokens. A host that needs other attachments or rich text passes its own composer in its place. Its draft can be controlled, or kept in the provider storage across remounts.

## UIC-COMMENT-COMPOSER-1 - Contract

### UIC-COMMENT-COMPOSER-1.1 - Parts

`CommentComposer` shall render a `ui-comment-composer` element holding a multi-line `TextField` in the `ui-comment-composer__field` slot, growing from two rows with its text, then a `ui-comment-composer__actions` element with the cancel button when it applies ([UIC-COMMENT-COMPOSER-1.4](#uic-comment-composer-14---cancelling)) and a primary submit `Button` in `ui-comment-composer__submit`. The text box is named by `label`, by default the provider's `addComment` string, with no visible label, and hinted by `placeholder`, by default the label. The submit button reads `submitLabel`, by default the provider's `comment` string, publishes the `Ctrl+Enter` shortcut, and is disabled while the draft is blank.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/core/strings/content.ts`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.2 - Submitting

Pressing the submit button, or Ctrl+Enter or Command+Enter in the composer, shall call `onSubmit` once with the full draft, including leading and trailing whitespace, then clear the accepted draft. If the host changes the value or owner during a synchronous submit, preserve the replacement, even when the host queues that update in the same event. A submit from the button moves focus to the text box, so the reader can write the next reply at once. Enter alone starts a new line. An empty or whitespace-only draft submits nothing. A key that belongs to an input method composition (pressed while composing, or reported with key code 229) shall neither submit nor cancel ([UIC-COMMENT-COMPOSER-1.4](#uic-comment-composer-14---cancelling)): the composer leaves it to the input method and to the surface around it, so an enclosing dialog does not close on it either.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/utils/is-composing-key.ts`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `src/components/comment-composer/comment-composer-keys.test.tsx`, `src/components/comment-composer/comment-composer-races.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.3 - Pending submits

When `onSubmit` returns a promise, the composer shall be pending until it settles: the root carries `data-pending`, the submit button shows its spinner and refuses presses, the chord submits nothing and there is no cancel. The text box stays editable. On acceptance, clear only the unchanged draft. A change of control mode, key or storage adapter gives the new owner an independent draft and pending state, even when the text is identical.

Within an app, uncontrolled composers with the same storage adapter and `persistKey` share one pending submit, including when the sender unmounts and a new editor opens before acceptance. They cannot send a duplicate. Acceptance clears unchanged copies of the submitted draft and removes the matching stored text immediately, even if the sender has unmounted. A newer edit in another copy survives. Clearing a submitted draft never schedules a delayed removal that could discard a later write. If the former adapter refuses access, the new draft stays usable.

A throw or rejection keeps the draft for another try. By default the composer shall announce the provider's `actionFailed` string in an [Inline Error](INLINE-ERROR.md) in `ui-comment-composer__error`, without exposing the error details. Editing, cancelling or retrying clears the alert. A failure in one draft shall never show up under another owner. A late rejection goes to the original owner’s error handler. Supplying `onSubmitError` takes over reporting the cause and suppresses the built-in alert.

Edits to another draft leave acceptance of the submitted draft independent, even when the reader returns to it before acceptance. Retyping the same words in the submitted draft preserves them even if the reader switches away again before acceptance.

An accepted submission under a hidden React `Activity` clears its matching stored text at once. The composer reconciles the retained draft on reveal, clearing only unchanged text under the original owner. Acceptance after reveal follows the same checks. An unmounted composer never asks a detached controller to clear its draft.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/utils/use-draft-submission.ts`, `src/utils/stored-draft-submission.ts`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `src/components/comment-composer/comment-composer-submit.test.tsx`, `src/components/comment-composer/comment-composer-races.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.4 - Cancelling

A ghost `Button` in `ui-comment-composer__cancel`, reading the provider's `cancel` string, shall show while the draft is not blank, or always with `onCancel`, unless the composer is disabled or pending. Pressing it, or Escape in the composer while it shows, shall clear the draft and call `onCancel`. Pressing the button shall then move focus to the text box, since the button goes once the draft clears, unless `onCancel` removed the composer. Escape with nothing to cancel is left to the surface around the composer, such as an overlay that closes on it.

Implementation: `src/components/comment-composer/comment-composer.tsx`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.5 - Draft

The draft shall be controlled by `value` with `onChange`, which reports every edit; uncontrolled, it starts at `defaultValue` (empty by default). With `persistKey`, an uncontrolled draft is read from and written to the provider storage under that key ([UIC-PROVIDER-6.1](PROVIDER.md#uic-provider-61---storage-adapter)), so a composer mounted again resumes it. Storage hears of an edit once typing pauses for 300 ms, as a message composer's draft does, and at once when the composer submits or focus leaves it, so typing does not write storage on every key.

A controlled draft skips storage reads and writes. When control ends without a `persistKey`, keep the latest controlled draft without calling `onChange` ([UIC-COMPOSITION-5.1](COMPOSITION.md#uic-composition-51---controllable-values)). When control ends with a `persistKey`, read the current saved draft for that key, falling back to the default if it is missing or unreadable.

Implementation: `src/core/controllable-state.ts`, `src/core/use-stored-state.ts`, `src/utils/use-draft-storage.ts`, `src/components/comment-composer/comment-composer.tsx`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `src/components/comment-composer/comment-composer-submit.test.tsx`, `src/components/comment-composer/comment-composer-races.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.6 - Disabled

With `isDisabled`, or inside a disabled or read-only fieldset, form or property panel ([UIC-FIELD-10.2](FIELD.md#uic-field-102---shared-disabled-state)), the root shall carry `data-disabled`, the text box and the submit button shall be disabled and there is no cancel button, so nothing is typed, submitted or cancelled; Escape leaves the draft as it is.

Implementation: `src/components/comment-composer/comment-composer.tsx`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `e2e/comment-composer.spec.ts`, `src/components/field/field-scope.test.tsx`

### UIC-COMMENT-COMPOSER-1.7 - Accessibility, hooks and caller attributes

The text box shall be the composer's only labelled control besides its buttons, and focus on mount with `autoFocus`. The reference stylesheets draw no focus frame around it, as for every composer: the caret shows where typing goes ([UIC-LABS-3.8](LABS.md#uic-labs-38---field-frames)). The composer shall carry the hooks below, append the caller's `className`, and forward caller `data-*` attributes, `id` and `ref` to its root.

Implementation: `src/components/comment-composer/comment-composer.tsx`
Verification: `src/components/comment-composer/comment-composer.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-1.8 - Compact start

The text box shall show `minRows` rows at least, by default two, also with `mentions`. With `actionsOnFocus`, the `ui-comment-composer__actions` element shall show only while focus is in the composer, the draft is not blank or a submit is pending; while focus is in the composer, Cancel shows even for an empty draft. In that mode, Cancel and Escape clear the draft as before ([UIC-COMMENT-COMPOSER-1.4](#uic-comment-composer-14---cancelling)) and then take focus out of the composer, so the actions fold away.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/components/comment-composer/rich/comment-mention-field.tsx`
Verification: `src/components/comment-composer/comment-composer.test.tsx`

## UIC-COMMENT-COMPOSER-2 - Mentions

### UIC-COMMENT-COMPOSER-2.1 - Suggestions

Create a stable `mentions` object with `createCommentMentions({ search, serialize, parse })` from `@flamboyantengineer/ui-components/comment-composer/rich`. Only the rich entry needs the [Rich Message Composer](MESSAGE-COMPOSER.md)'s optional peers ([UIC-MESSAGE-COMPOSER-4.1](MESSAGE-COMPOSER.md#uic-message-composer-41---entry-point-and-engine)). With `mentions`, the `ui-comment-composer__field` slot holds the rich editor (`ui-message-composer`) with a `role="textbox"` input named by `label`.

At the start of a line or after a space, typing `@` shall call `search` with the query following it and an `AbortSignal`. The signal aborts when the query changes, the list closes, the composer unmounts or the host replaces the `mentions` object. A new source answers the current open query afresh. A late answer never replaces its results. The default parser suppresses lookups inside closed code spans, including spans across lines. Each character narrows the list, including spaces within a name (`@Ana Lo`). Once a query containing a space finds nobody, the list closes and typing on stops searching (UIC-MESSAGE-COMPOSER-4.13).

The text box publishes `aria-haspopup="listbox"` and `aria-autocomplete="list"`, `aria-controls` while the list is open and `aria-activedescendant` for the active option. The listbox (`ui-message-composer__completions`) is named by the provider's `suggestions` string. Options show the candidate's avatar, name and `description`. A pending search displays a loading message and a rejected one shows the provider's `actionFailed` string. The list opens below the composer, aligned with its start, or above it if there is too little room below including the popover's margin. It stays inside the element returned by `getListBoundary`, defaulting to the document's body.

Implementation: `src/components/comment-composer/rich/comment-mention-field.tsx`, `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/message-composer/rich/use-rich-completions.ts`
Verification: `src/components/comment-composer/rich/comment-mention-editing.test.tsx`, `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-2.2 - Choosing a person

The arrows shall move the active option, wrapping at the ends. Plain Enter or Tab inserts the visible active option as an atomic chip (`ui-message-composer__pill` with `data-kind="trigger"`) showing its name, followed by a space. An existing following space is reused and the caret moves past it. Without a visible option, Enter breaks the line and Tab moves focus onward. Ctrl+Enter or Command+Enter submits the current text even while suggestions are visible (UIC-COMMENT-COMPOSER-1.2).

Escape closes the list until the next edit or caret move. A second Escape cancels the draft as usual. Backspace or Delete next to a chip removes it whole and announces the removal in a status region.

Implementation: `src/components/comment-composer/rich/comment-mention-field.tsx`, `src/components/message-composer/rich/rich-content.tsx`, `src/components/message-composer/rich/use-rich-completions.ts`
Verification: `src/components/comment-composer/rich/comment-mention-editing.test.tsx`, `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-2.3 - Tokens in the text

The draft, `onChange` and `onSubmit` shall hold plain text in which each chip is the token `serialize` writes for its person, by default `serializeMention`'s `@[Name](id)`, which escapes `\`, `]` in the name and `\`, `)` in the id with a backslash. A `defaultValue`, `value` or stored draft is read back with `parse`, by default `parseMentions`, which splits text into `text` runs and `mention` segments (the raw token, `id` and `name`); each mention shows as a chip. `serialize` and `parse` let a host keep its own token format, as long as `parse` reads what `serialize` writes. While disabled, the editor refuses typing and asks `search` nothing; `autoFocus` focuses it on mount.

The mention field edits plain text with atomic mentions. Typing backticks or pressing Ctrl+B or Ctrl+I leaves the source free of automatic formatting. Stored code fences, language names and line breaks stay intact on unrelated edits. Copy and cut write the selected source to the plain-text clipboard, including the raw tokens and one newline per line break.

Token recognition belongs to the edit that produced the token. Each paste or cut starts a new undo step. Undo and redo include that conversion and keep earlier edits available, even when a custom parser updates a chip's name. A caret inside a newly recognized token snaps to the nearer edge without selecting the chip.

Changing `persistKey`, switching storage adapters or handing a keyed draft between the host and storage resets the editor's undo history, moves the caret to the end and discards outstanding suggestion requests. This applies even when both drafts have the same text. The mention field receives an opaque `draftKey` for keyed drafts.

Implementation: `src/components/message-composer/rich/composer-field.ts`, `src/components/comment-composer/comment-composer.tsx`, `src/components/message-composer/rich/rich-message-composer.tsx`, `src/components/comment-composer/comment-mentions.ts`, `src/components/comment-composer/rich/comment-mention-field.tsx`
Verification: `src/components/comment-composer/rich/comment-mention-editing.test.tsx`, `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/comment-mentions.test.ts`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`, `e2e/comment-composer.spec.ts`

### UIC-COMMENT-COMPOSER-2.4 - Mention kinds

A `MentionCandidate` may specify `kind`, defaulting to `person`. Other kinds include `group`, `assistant` and the host's own kinds. Suggestions are identified by the pair of kind and id, so a group can share a person's id. A group's optional `count` follows its `description`, joined by a middle dot and formatted with the provider's `mentionGroupCount` string ("4 members").

`serializeMention` writes a person as `@[Name](id)` and another kind as `@kind[Name](id)`. The kind must start with a lower-case ASCII letter and contain up to 64 lower-case ASCII letters, digits or hyphens. Each name and id must fit within 256 UTF-16 code units before escaping and contain no carriage return or line feed. Serialization throws an `Error` for an unsupported value and the suggestion list skips any individual candidate whose serializer throws.

`parseMentions` enforces the same bounds and gives each mention its `mentionKind`. A token inside a code span (between equal runs of backticks) or escaped with a backslash stays plain text. The segments always join back into the original text. Parsing takes time proportional to the length of the text even with repeated unclosed `@[` or backtick runs.

Implementation: `src/components/comment-composer/comment-mentions.ts`, `src/components/comment-composer/comment-scan.ts`, `src/components/comment-composer/rich/comment-mention-field.tsx`, `src/core/strings/content.ts`
Verification: `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/comment-mentions.test.ts`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`

### UIC-COMMENT-COMPOSER-2.5 - Typed and pasted mentions

The parser recognizes complete tokens however they enter the draft. Typing or pasting `@[Ana](7)` produces a chip with the default parser. Write `\@[Ana](7)` to keep the token literal. An ordinary name such as `@Ana` stays plain text unless the user chooses a suggestion or the host resolves a paste.

The default name and id must each contain a non-whitespace character. Blank values stay literal in stored text, throw on serialization and disqualify only their own suggestion. Within a name or id, a backslash quotes another backslash, an `@` or the field's closing delimiter (`]` for names and `)` for ids). Other backslashes stay in the value. The serializer quotes embedded mention openers. A fresh unescaped opener starts a new token, so `@[First](oops and @[Ana](a)` keeps the unfinished part visible and mentions Ana.

A single line break can occur in a backtick code span. A blank line ends the paragraph, so a stray backtick cannot hide mentions in the next paragraph.

`resolvePaste` receives pasted plain text before insertion. Its returned segments replace the paste with the text and serialized mentions they contain. Returning `null` or `undefined` inserts the original text. Typing never calls `resolvePaste`.

Implementation: `src/components/comment-composer/comment-mentions.ts`, `src/components/comment-composer/rich/comment-mention-field.tsx`, `src/components/comment-composer/rich/create-comment-mentions.tsx`
Verification: `src/components/comment-composer/comment-mentions.test.ts`, `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`

### UIC-COMMENT-COMPOSER-2.6 - Deferred mention field

With `mentions` and `deferMentions`, the composer shall draw a plain text area in the mention field's place, as its `ui-comment-composer__field` slot, carrying `data-deferred` on its root, while focus has not entered the composer and the draft holds no mention or image: a composer far from view, such as the reply box of one of many comment cards, then costs a text area rather than an editor: no field parts, no measured rows. The text area has the same label, placeholder, draft and rows. Once focus enters it, the mention field shall be drawn after it with the draft and focus itself as soon as its editor exists, and the text area shall go once focus has left it for the field: until then the text area keeps the focus and what is typed, so no key is lost however soon it comes, and the reader types on in the field and `@` lists people at once, including the first keys after a click or Tab; the field then stays for the composer's life, whatever `deferMentions` later says. A draft holding a mention, or `deferMentions` false, draws the mention field from the start. Focus on another of the composer's controls, such as the add image button, draws the field in the text area's place and stays on that control, so its first press acts; images it adds before the editor exists go in as soon as it does. With `images`, image files dropped or pasted on the text area draw the field too and go in at its caret. The handoff preserves the text area's selection and its direction. A pointer places its caret or finishes selecting before focus moves. A mention field focused before it has heard focus, as this one is, lists suggestions all the same. The reference stylesheet, which the shadcn/ui one builds on here, draws the stand-in as the field at rest, its frame, padding and editor's line, so nothing moves as one replaces the other, and gives it no width of its own: a composer sized to its content, such as a card sized to its text, is no wider for the stand-in than for the field. A host's own sheet gives the stand-in (`textarea.ui-comment-composer__field`) the same.

`autoFocus` focuses the stand-in on mount and starts the same handoff. A mention field drawn from the start also stays mounted after it receives focus, even if the draft later loses its last mention.

Once the mention field has taken focus, the composer stops checking whether it may defer the field. The field parses each new draft once.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/components/comment-composer/deferred-mentions.tsx`, `src/components/message-composer/rich/use-rich-completions.ts`, `src/components/message-composer/rich/rich-content.tsx`, `labs/reference/comment-composer.css`
Verification: `src/components/comment-composer/rich/comment-mention-editing.test.tsx`, `src/components/comment-composer/rich/comment-mention-interactions.test.tsx`, `src/components/comment-composer/rich/comment-mention-field.test.tsx`, `e2e/comment-composer.spec.ts`

## UIC-COMMENT-COMPOSER-3 - Images

### UIC-COMMENT-COMPOSER-3.1 - Image tokens

A comment's text shall name each image with a token in Markdown's image syntax, `![alt](source)`, with an optional size word after a bar at the end of the alt text: `![Pump curve|small](asset:7f3a)`. The size is `small`, `medium` or `full`; any other word after the bar stays part of the alt text. `source` is the host's own name for a stored image, such as an asset id or a file the host keeps on disk: a nonblank run of up to 2048 UTF-16 code units without spaces, line breaks or control characters, never read or fetched by the library itself. A backslash quotes `\`, `[`, `]` and `|` in the alt text and `\`, `(` and `)` in the source. `serializeCommentImage({ source, alt, size })` writes a token, turning line breaks in the alt text into spaces and keeping its first thousand characters, and throws an `Error` for a source the reader cannot read back; `parseCommentImages(text)` splits text into `text` runs and `image` segments (`text`, `source`, `alt`, `size`) that join back into the text. A token inside a code span (which, as for mentions, may cross a single line break) or after a backslash, a token with a space or line break in its source, or with a line break in its alt text, stays text. Both need no rich text peer, so a host or an agent writes comments with images without the editor: an image alone on its line stands as a block at its size, images sharing a line with only spaces between them form a row, and an image inside a sentence sits in it at the text's height ([UIC-COMMENT-THREAD-3.6](COMMENT-THREAD.md#uic-comment-thread-36---images)).

Implementation: `src/components/comment-composer/comment-images.ts`, `src/components/comment-composer/comment-scan.ts`
Verification: `src/components/comment-composer/comment-images.test.ts`

### UIC-COMMENT-COMPOSER-3.2 - Adding images

Create a stable `images` object with `createCommentImages({ upload, resolve, choose, accept, maxBytes })` from `@flamboyantengineer/ui-components/comment-composer/rich`. With `images`, the composer's field is the rich editor, as with mentions (UIC-COMMENT-COMPOSER-2.1), and it may have both; `deferMentions` defers it the same way until focus enters, unless the draft holds an image. The actions row shall start with an icon-only ghost button in `ui-comment-composer__add-image`, the `image` glyph, named and tipped by the provider's `addImage` string: it opens the system file chooser for several files of the types `accept` lists (by default `image/*`, read as [UIC-FILE-UPLOAD-2.1](FILE-UPLOAD.md#uic-file-upload-21---accepted-types) reads its list), or with `choose`, a menu of `uploadImage`, which opens the chooser, and `chooseImage`, which calls `choose` and puts in the images it answers with. Images chosen, in the system's chooser or the host's, belong to the draft they were asked for: once the composer shows another draft (another `persistKey` or storage), the comment was sent or cancelled, or the composer is disabled, a late choice is dropped. Image files pasted into the text box (a copied image or file, not text copied from an application with a picture of itself beside, as UIC-MESSAGE-COMPOSER-3.2 tells them apart) and image files dropped on it go in too.

Chosen and pasted images, and the images `choose` gives, go in on a line of their own at the caret, in one row when there are several: on the caret's line when it is empty, else after the text before the caret, with the text after it on the next line; the caret then starts the line after them, a new one when none follows, so the reader writes on below. Dropped images go in where they are let go, inside a sentence too. Each insertion is one undo step. A file of another type, or larger than `maxBytes`, is not uploaded: the composer shows `imagesRefused` with their count in `ui-comment-composer__error` until the next edit.

Implementation: `src/components/comment-composer/comment-composer.tsx`, `src/components/comment-composer/rich/create-comment-images.tsx`, `src/components/comment-composer/rich/comment-mention-field.tsx`, `src/components/comment-composer/rich/comment-image-insert.ts`, `src/utils/is-accepted-type.ts`, `src/components/message-composer/rich/composer-images.ts`, `src/components/message-composer/rich/composer-field.ts`, `src/core/strings/content.ts`
Verification: `src/components/comment-composer/rich/comment-composer-images.test.tsx`, `src/utils/is-accepted-type.test.ts`, `e2e/comment-composer-images.spec.ts`

### UIC-COMMENT-COMPOSER-3.3 - Uploads

Each file shall be stored through `upload(file, { signal, onProgress })`, which answers with `{ source, alt? }`. Until it answers, the draft holds the image with a pending source only this page knows, showing the file itself and a small `ProgressBar` (`ui-comment-composer__image-progress`) named by `imageUploading`, at the share `onProgress` reports, else indeterminate. An answer whose source no token can hold (UIC-COMMENT-COMPOSER-3.1) counts as a failed upload, and such an image from `choose` is left out; development builds warn of both. Once stored, the composer writes the host's source in its place, keeping the size and alt text the reader gave it (the host's `alt` when the reader gave none), whether the field is drawn or deferred. That change is no undo step and keeps the steps before it, so Undo and Redo work on across a finished upload, and an image Undo brings back after its upload was stored takes its source too. A failed upload shows `imageUploadFailed` in an `InlineError` (`ui-comment-composer__image-error`) with Retry, which uploads the file again; an upload this page no longer knows, as after a reload, shows the same error without Retry. While the draft holds an image still uploading or failed, submit is disabled and the chord submits nothing. Removing an image from its menu, or cancelling the draft, aborts the signal of each upload it held. An image deleted from the text keeps its upload, since Undo can bring it back, until the draft is sent or cancelled, the composer turns to another draft or it unmounts. Uploads that the draft still names outlive the composer that started them, so a reply box drawn again picks its uploads up where they are. Once an upload is stored the page keeps only the host's answer: it drops the file, and its preview as soon as the picture from the host's address takes its place.

Implementation: `src/components/comment-composer/use-comment-draft.ts`, `src/components/comment-composer/comment-image-uploads.ts`, `src/components/comment-composer/comment-composer.tsx`, `src/components/comment-composer/rich/comment-image-edit.tsx`
Verification: `src/components/comment-composer/rich/comment-image-release.test.tsx`, `src/components/comment-composer/comment-images.test.ts`, `src/components/comment-composer/rich/comment-composer-images.test.tsx`

### UIC-COMMENT-COMPOSER-3.4 - Images in the draft

In the text box each image shall be an atomic node (`ui-message-composer__image`, holding `ui-comment-composer__image`) that the reader can select, delete with Backspace or Delete like a pill (UIC-MESSAGE-COMPOSER-4.3), and drag to another place in the text. It shows the picture its source resolves to (`ui-comment-composer__image-picture`, named by its alt text), or its alt text, else `imageMissing`, in `ui-comment-composer__image-missing` for a source `resolve` does not keep and for an address that does not load, until the source resolves to another. It publishes `data-placement` (`block` on a line of images only, else `inline`), `data-size` when it stands on such a line with a size, `data-status` (`uploading`, `failed`, `interrupted` or `missing`) and `data-selected` while the editor selects it. While the composer is editable, its menu button (`ui-comment-composer__image-menu`, a `DropdownMenu` named `imageOptions`) offers the sizes under `imageSizeTitle` as check items, `imageSize` of `small`, `medium` and `full`, the current one checked; `editImageDescription`, which opens a popover (`ui-comment-composer__image-description`, titled `imageDescription`) with a text field that saves the alt text on Enter or Save; and `removeImage`. Each change rewrites the image's token and is one undo step.

Implementation: `src/components/comment-composer/rich/comment-image-edit.tsx`, `src/components/message-composer/rich/composer-pill.tsx`, `src/components/message-composer/rich/composer-schema.ts`, `labs/reference/comment-composer.css`
Verification: `src/components/comment-composer/rich/comment-composer-images.test.tsx`, `e2e/comment-composer-images.spec.ts`

### UIC-COMMENT-COMPOSER-3.5 - Sources the host keeps

`resolve(source)` shall be the only way an image's address reaches the page: an image loads only from the address it answers, with no referrer, so a comment never makes the reader's browser fetch an address its writer chose. An image whose source it answers nothing for, such as a web address pasted as a token, shows as its alt text, in the draft and in the thread.

Implementation: `src/components/comment-composer/rich/comment-image-edit.tsx`, `src/components/comment-thread/comment-text-images.tsx`
Verification: `src/components/comment-composer/rich/comment-composer-images.test.tsx`, `src/components/comment-thread/comment-text-images.test.tsx`

## Hooks

| Hook                                     | Kind      | Values                                          | Description                                                                                                                                                      |
| ---------------------------------------- | --------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-comment-composer`                    | root      |                                                 | The composer.                                                                                                                                                    |
| `ui-comment-composer__field`             | slot      |                                                 | The multi-line text field (also `ui-text-field`), or with `mentions` the rich editor (also `ui-message-composer`), or its plain text area while `data-deferred`. |
| `ui-comment-composer__actions`           | slot      |                                                 | The row of buttons under the text box.                                                                                                                           |
| `ui-comment-composer__add-image`         | slot      |                                                 | With `images`: the add image button, or the menu button with `choose` (also `ui-button`).                                                                        |
| `ui-comment-composer__image`             | slot      |                                                 | An image in the draft, inside `ui-message-composer__image`.                                                                                                      |
| `ui-comment-composer__image-picture`     | slot      |                                                 | The image's picture (`<img>`).                                                                                                                                   |
| `ui-comment-composer__image-missing`     | slot      |                                                 | An image's alt text, or `imageMissing`, where no picture shows.                                                                                                  |
| `ui-comment-composer__image-progress`    | slot      |                                                 | An uploading image's progress (also `ui-progress-bar`).                                                                                                          |
| `ui-comment-composer__image-error`       | slot      |                                                 | A failed or interrupted upload (also `ui-inline-error`).                                                                                                         |
| `ui-comment-composer__image-menu`        | slot      |                                                 | An image's menu button (also `ui-dropdown-menu`).                                                                                                                |
| `ui-comment-composer__image-description` | slot      |                                                 | The popover that edits an image's alt text (also `ui-popover`).                                                                                                  |
| `ui-comment-composer__cancel`            | slot      |                                                 | The cancel button (also `ui-button`).                                                                                                                            |
| `ui-comment-composer__submit`            | slot      |                                                 | The submit button (also `ui-button`).                                                                                                                            |
| `ui-comment-composer__error`             | slot      |                                                 | The default submit failure alert (also `ui-inline-error`).                                                                                                       |
| `data-pending`                           | state     | `true`                                          | A submit is in progress.                                                                                                                                         |
| `data-disabled`                          | state     | `true`                                          | The composer refuses typing and submitting.                                                                                                                      |
| `data-placement`                         | attribute | `block`, `inline`                               | On an image: on a line of images only, or inside text.                                                                                                           |
| `data-size`                              | attribute | `small`, `medium`, `full`                       | On an image on a line of images only: its size word.                                                                                                             |
| `data-status`                            | state     | `uploading`, `failed`, `interrupted`, `missing` | On an image: its upload's state, or a source the host does not keep or that does not load.                                                                       |
| `data-selected`                          | state     | `true`                                          | On an image: the editor selects it.                                                                                                                              |
| `data-deferred`                          | state     | `true`                                          | The plain text box stands in for the mention field until focus enters (`deferMentions`).                                                                         |
