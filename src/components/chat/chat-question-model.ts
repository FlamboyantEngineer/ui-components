// The data of an agent's questions, the reader's drafts of their answers and the answers they send.

import { createHooks } from '../../core/hooks.js';

/** `single`: one option (radios); `multiple`: any options (checkboxes); `none`: free text only. */
export type ChatQuestionSelectionMode = 'single' | 'multiple' | 'none';

/** `pending` asks; `answered` and `dismissed` collapse to a summary. */
export type ChatQuestionStatus = 'pending' | 'answered' | 'dismissed';

/** One answer the agent offers. */
export interface ChatQuestionOption {
  /** Identifies the option in the answers. */
  id: string;
  /** The option's name: it names its radio or checkbox. */
  label: string;
  /** A line under the label that describes the option, as Markdown. */
  description?: string | undefined;
  /** Marks the option the agent recommends with a "Recommended" badge. */
  isRecommended?: boolean | undefined;
  /** Markdown shown beside the options while the option has focus or is chosen. */
  preview?: string | undefined;
}

/** One question of a card. */
export interface ChatQuestionItem {
  /** Identifies the question in the answers. */
  id: string;
  /**
   * The question, as the agent asks it, in Markdown: its opening paragraph names the question and
   * the blocks after it, such as lists, say more.
   */
  question: string;
  /** A short label for the question, drawn as a chip. */
  header?: string | undefined;
  /** How the reader answers: one option, several, or in their own words only. */
  selectionMode: ChatQuestionSelectionMode;
  /** The answers offered, in order. Ignored with `selectionMode: 'none'`. */
  options: readonly ChatQuestionOption[];
  /** Adds an "Other" option with a field for the reader's own words. */
  allowsOther?: boolean | undefined;
}

/** The reader's answer to one question. */
export interface ChatQuestionAnswer {
  questionId: string;
  /** The options chosen, in the order they are offered. */
  optionIds: string[];
  /** The reader's own words: the text given for Other, or a free-text answer. */
  otherText?: string;
}

/** A card of questions as a message part carries it. */
export interface ChatQuestionData {
  /** Identifies the card. */
  id: string;
  /** The questions, in order: several are asked one at a time. */
  questions: readonly ChatQuestionItem[];
  status: ChatQuestionStatus;
  /** The answers an `answered` card sums up. */
  answers?: readonly ChatQuestionAnswer[] | undefined;
}

/** What the reader has chosen and typed for one question so far. */
export interface QuestionDraft {
  optionIds: readonly string[];
  /** The reader chose Other. */
  isOther: boolean;
  /** The words for Other, or the free-text answer; kept while Other is not chosen. */
  otherText: string;
}

export const emptyDraft: QuestionDraft = { optionIds: [], isOther: false, otherText: '' };

/** How a card's tabs mark an answered question: a check before the label, or the stylesheet alone. */
export type ChatQuestionAnsweredMark = 'icon' | 'style';

export const chatQuestionHooks = createHooks('chat-question', [
  'form',
  'tabs',
  'tab',
  'progress',
  'panel',
  'item',
  'question',
  'body',
  'answer',
  'options',
  'option',
  'recommended',
  'description',
  'check',
  'other',
  'text',
  'preview',
  'error',
  'actions',
  'back',
  'next',
  'submit',
  'dismiss',
  'announcement',
  'summary',
  'summary-item',
  'summary-question',
  'summary-answer',
  'summary-choices',
  'summary-choice',
  'summary-label',
  'summary-description',
  'status',
]);

function hasText(text: string | undefined): boolean {
  return Boolean(text?.trim());
}

/**
 * A draft as the question now reads it: options it no longer offers dropped, one option at most
 * for a single choice (none with Other), and Other only while the question allows it; a free-text
 * question keeps only its words. The draft itself comes back while it still fits.
 */
export function normalizeDraft(item: ChatQuestionItem, draft: QuestionDraft = emptyDraft) {
  const offered = new Set(item.options.map((option) => option.id));
  const isText = item.selectionMode === 'none';
  const isOther = !isText && draft.isOther && Boolean(item.allowsOther);
  let optionIds = isText ? [] : draft.optionIds.filter((id) => offered.has(id));
  if (item.selectionMode === 'single') optionIds = isOther ? [] : optionIds.slice(0, 1);
  const isSame =
    isOther === draft.isOther &&
    optionIds.length === draft.optionIds.length &&
    optionIds.every((id, index) => id === draft.optionIds[index]);
  return isSame ? draft : { ...draft, optionIds, isOther };
}

/**
 * Whether a question has an answer: words for a free-text question; otherwise an option it offers or
 * Other, and words whenever Other is chosen.
 */
export function isQuestionAnswered(item: ChatQuestionItem, given: QuestionDraft = emptyDraft) {
  const draft = normalizeDraft(item, given);
  if (item.selectionMode === 'none') return hasText(draft.otherText);
  if (draft.isOther) return hasText(draft.otherText);
  return draft.optionIds.length > 0;
}

/** Selected options in the same order the question offers them. */
function chosenOptions(item: ChatQuestionItem, ids: readonly string[]) {
  const selected = new Set(ids);
  return item.options.filter((option) => selected.has(option.id));
}

/** The answer a draft gives: the options chosen in offered order, and trimmed words when given. */
export function toAnswer(item: ChatQuestionItem, given: QuestionDraft = emptyDraft) {
  const draft = normalizeDraft(item, given);
  const isText = item.selectionMode === 'none';
  const optionIds = isText ? [] : chosenOptions(item, draft.optionIds).map(({ id }) => id);
  const answer: ChatQuestionAnswer = { questionId: item.id, optionIds };
  if (isText || draft.isOther) answer.otherText = draft.otherText.trim();
  return answer;
}

/** The draft after a pick in a group of radios, where `otherValue` stands for Other. */
export function pickSingle(draft: QuestionDraft, value: string, otherValue: string) {
  return value === otherValue
    ? { ...draft, optionIds: [], isOther: true }
    : { ...draft, optionIds: [value], isOther: false };
}

/** The draft after a toggle in a group of checkboxes, where `otherValue` stands for Other. */
export function pickMultiple(draft: QuestionDraft, values: readonly string[], otherValue: string) {
  return {
    ...draft,
    optionIds: values.filter((value) => value !== otherValue),
    isOther: values.includes(otherValue),
  };
}

/** A preview needs visible Markdown text to occupy the preview column. */
export function hasOptionPreview(option: ChatQuestionOption): boolean {
  return hasText(option.preview);
}

/**
 * The option whose preview shows: the focused option, or else the first chosen option with a
 * preview. A focused option without a preview shows none.
 */
export function findPreviewOption(
  item: ChatQuestionItem,
  { draft, focusedId }: { draft: QuestionDraft; focusedId: string | null },
): ChatQuestionOption | undefined {
  if (focusedId !== null) {
    return item.options.find((option) => option.id === focusedId && hasOptionPreview(option));
  }
  const selected = new Set(draft.optionIds);
  return item.options.find((option) => selected.has(option.id) && hasOptionPreview(option));
}

/** One thing an answer holds, as a summary shows it: a chosen option, or the reader's words. */
export interface AnswerChoice {
  key: string;
  label: string;
  /** The chosen option's description, as Markdown. */
  description?: string | undefined;
}

/**
 * What an answer holds: the chosen options in offered order, then the reader's words; a `none`
 * question holds only the words.
 */
export function listAnswerChoices(
  item: ChatQuestionItem,
  answer: ChatQuestionAnswer,
): AnswerChoice[] {
  const options = item.selectionMode === 'none' ? [] : chosenOptions(item, answer.optionIds);
  const choices: AnswerChoice[] = options.map(({ id, label, description }) => ({
    key: `option:${id}`,
    label,
    description,
  }));
  const text = readAnswerText(answer);
  return text ? [...choices, { key: 'text', label: text }] : choices;
}

/** The reader's own words in an answer, trimmed, when they gave any. */
export function readAnswerText(answer: ChatQuestionAnswer | undefined): string | undefined {
  return answer?.otherText?.trim() || undefined;
}
