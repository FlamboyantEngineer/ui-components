import { english } from '../locales/en/chat-approval-picker.js';
import { defineStrings } from '../message-format.js';
/** Strings of the chat approval picker: the choice's name and its trigger's name. */
export interface ChatApprovalPickerStrings {
  /** Names the choice of how much an assistant may do without asking; heads the menu. */
  chatApproval: string;
  /**
   * Names the picker's trigger by what the choice is called and the level in force, holding the
   * level's label so that the name contains the visible text.
   */
  chatApprovalTrigger: (label: string, level: string) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const chatApprovalPickerStrings = defineStrings<ChatApprovalPickerStrings>(english, {
  chatApprovalTrigger: (label, level) => ({ label, level }),
});
