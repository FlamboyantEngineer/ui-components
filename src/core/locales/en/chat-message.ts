// Generated from en.json by scripts/generate-locales.mjs. Edit the JSON file, not this one.
import type { ModuleMessages } from '../../message-format.js';
import type { ChatMessageStrings } from '../../strings/chat-message.js';

/** The English text of `src/core/strings/chat-message.ts`, the default it renders with. */
// prettier-ignore
export const english: ModuleMessages<ChatMessageStrings> = {"chatMessageLabel":"{author}{hasBoth, select, true {, } other {}}{time}","chatDelivery":"{delivery, select, sending {Sending} sent {Sent} delivered {Delivered} read {Read} other {Not sent}}","chatMessageDeleted":"Message deleted","chatStopped":"Stopped","chatQuoteLabel":"Quote from {authorName}: {excerpt}","chatTyping":"{count, plural, =0 {} one {{first} is typing…} =2 {{names} are typing…} other {{first} and {others} others are typing…}}","chatThinking":"Thinking…","chatSeenBy":"{others, plural, =0 {Seen by {names}} other {Seen by {first}, {second} and # others}}","chatNewMessages":"New messages"};
