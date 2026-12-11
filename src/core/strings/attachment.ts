import { english } from '../locales/en/attachment.js';
import { defineStrings } from '../message-format.js';
/** Strings of attachments and attachment lists. */
export interface AttachmentStrings {
  /** Names a list of attachments. */
  attachmentList: string;
  /** Names the button that opens an image attachment in the media viewer, from the file name. */
  viewAttachment: (name: string) => string;
  /** Names an attachment's upload progress, from the file name. */
  attachmentUploading: (name: string) => string;
  /** Explains a failed upload the host gave no reason for, from the file name. */
  attachmentFailed: (name: string) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const attachmentStrings = defineStrings<AttachmentStrings>(english, {
  viewAttachment: (name) => ({ name }),
  attachmentUploading: (name) => ({ name }),
  attachmentFailed: (name) => ({ name }),
});
