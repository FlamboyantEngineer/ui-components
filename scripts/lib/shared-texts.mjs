// Built-in texts that say the same thing under several keys. The language files hold such a text once,
// under the key named here second, and the scripts that write and copy them give every key its text.
// A key whose text is only equal by chance in the languages so far keeps its own line in the files.

import { readFileSync } from 'node:fs';

/** Each key that takes its text from another, by the key that holds it. */
export const sharedTexts = /** @type {const} */ ({
  mergeViewResult: 'toolCallResult',
  expressionResult: 'toolCallResult',
  submitFeedback: 'questionSubmit',
  chatReasoningStreaming: 'chatThinking',
  chatNew: 'newChat',
  codeBlockApply: 'apply',
  rowActions: 'actions',
  conditionActions: 'actions',
  uploadSignatureImage: 'uploadImage',
  textDiffPreviousChange: 'redlinePreviousChange',
  textDiffNextChange: 'redlineNextChange',
  treeGoToNewPosition: 'redlineGoToNewPosition',
  treeGoToOldPosition: 'redlineGoToOldPosition',
});

/**
 * A language file's messages with the shared texts under each of their keys.
 *
 * @template {Record<string, string>} M
 * @param {M} messages
 * @returns {M & Record<keyof typeof sharedTexts, string>}
 */
export function expandSharedTexts(messages) {
  const shared = Object.entries(sharedTexts).map(([key, source]) => {
    const text = messages[source];
    if (key in messages || text === undefined) {
      throw new Error(
        `Give the text of ${key} once, under ${source} (scripts/lib/shared-texts.mjs)`,
      );
    }
    return [key, text];
  });
  return { ...messages, ...Object.fromEntries(shared) };
}

/**
 * The messages of a language file, complete.
 *
 * @param {string} path
 * @returns {Record<string, string>}
 */
export function readLanguageFile(path) {
  return expandSharedTexts(JSON.parse(readFileSync(path, 'utf8')));
}
