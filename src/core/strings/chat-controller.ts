import { english } from '../locales/en/chat-controller.js';
import { defineStrings } from '../message-format.js';

/** Strings of the chat controller. */
export interface ChatControllerStrings {
  /** The error a failed reply shows when the failure gives no reason. */
  chatReplyFailed: string;
}

/** The module's text, which takes no arguments. */
export const chatControllerStrings = defineStrings<ChatControllerStrings>(english, {});
