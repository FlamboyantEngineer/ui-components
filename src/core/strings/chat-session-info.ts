import { english } from '../locales/en/chat-session-info.js';
import { defineStrings } from '../message-format.js';
/** Strings of a chat's session details: the menu item that shows them and what each row names. */
export interface ChatSessionInfoStrings {
  /** Heads the section of the composer's "+" menu that holds the session's item. */
  chatSessionSection: string;
  /** Names the "+" menu's item that shows the session's details, and heads the details. */
  chatSessionInfo: string;
  /** Names the row of the providers that served the models. */
  chatSessionProvider: string;
  /** Names the row of the models that answered. */
  chatSessionModel: string;
  /** Names the row of how long the model worked. */
  chatSessionWorkTime: string;
  /** Names the row of the tokens the model read. */
  chatSessionInputTokens: string;
  /** Names the row of the tokens the model spent thinking. */
  chatSessionThinkingTokens: string;
  /** Names the row of the tokens the model wrote. */
  chatSessionOutputTokens: string;
  /** Stands for a provider or model no reply reported. */
  chatSessionUnknown: string;
  /** A work time in whole hours, minutes and seconds, the larger units left out while they are 0. */
  chatSessionDuration: (hours: number, minutes: number, seconds: number) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const chatSessionInfoStrings = defineStrings<ChatSessionInfoStrings>(english, {
  chatSessionDuration: (hours, minutes, seconds) => ({ hours, minutes, seconds }),
});
