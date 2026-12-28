// Questions a code helper asks while setting up a small notes app, and a recipe planner's.

import type { ChatQuestionAnswer, ChatQuestionItem } from '../../src/components/chat/index.js';

export const databaseQuestion: ChatQuestionItem = {
  id: 'database',
  question: 'Which database should the notes app use?',
  header: 'Database',
  selectionMode: 'single',
  allowsOther: true,
  options: [
    {
      id: 'postgres',
      label: 'PostgreSQL',
      description: 'Relational, with JSON columns and full-text search.',
      isRecommended: true,
      preview: [
        '```sql',
        'CREATE TABLE notes (',
        '  id serial PRIMARY KEY,',
        '  body text NOT NULL',
        ');',
        '```',
      ].join('\n'),
    },
    {
      id: 'sqlite',
      label: 'SQLite',
      description: 'One file beside the app, no server to run.',
      preview: ['```sql', 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);', '```'].join(
        '\n',
      ),
    },
    { id: 'mysql', label: 'MySQL', description: 'A widely hosted relational server.' },
  ],
};

export const featuresQuestion: ChatQuestionItem = {
  id: 'features',
  question: 'Which features should the first version include?',
  header: 'Features',
  selectionMode: 'multiple',
  allowsOther: true,
  options: [
    { id: 'sign-in', label: 'Sign-in', description: 'Accounts with email and password.' },
    { id: 'search', label: 'Search', isRecommended: true },
    { id: 'export', label: 'Export to CSV' },
  ],
};

export const nameQuestion: ChatQuestionItem = {
  id: 'name',
  question: 'What should the app be called?',
  header: 'Name',
  selectionMode: 'none',
  options: [],
};

export const layoutQuestion: ChatQuestionItem = {
  id: 'layout',
  question: 'How should the notes page be laid out?',
  header: 'Layout',
  selectionMode: 'single',
  options: [
    {
      id: 'list',
      label: 'One list',
      preview: '**One list** of notes, newest first.\n\n- Title and first line\n- Edited time',
    },
    {
      id: 'columns',
      label: 'Two columns',
      isRecommended: true,
      preview:
        '**Two columns**: the list on the left and the open note on the right.\n\n| Left | Right |\n| --- | --- |\n| Notes | Open note |',
    },
    {
      id: 'board',
      label: 'Board',
      preview: '**A board** of cards grouped by tag, such as _Ideas_, _Doing_ and _Done_.',
    },
  ],
};

export const servingsQuestion: ChatQuestionItem = {
  id: 'servings',
  question: 'How many people are you cooking for?',
  header: 'Servings',
  selectionMode: 'single',
  allowsOther: true,
  options: [
    { id: 'two', label: 'Two' },
    { id: 'four', label: 'Four', isRecommended: true },
    { id: 'six', label: 'Six' },
  ],
};

export const toppingsQuestion: ChatQuestionItem = {
  id: 'toppings',
  question: 'Which toppings should the soup have?',
  selectionMode: 'multiple',
  allowsOther: true,
  options: [
    { id: 'herbs', label: 'Fresh herbs' },
    { id: 'croutons', label: 'Croutons', description: 'Baked from yesterday’s bread.' },
    { id: 'cream', label: 'Sour cream' },
  ],
};

export const setupQuestions = [databaseQuestion, featuresQuestion, nameQuestion];

/** Seven questions, more tabs than a narrow card shows at once. */
export const tripQuestions: ChatQuestionItem[] = [
  'Destination',
  'Dates',
  'Travellers',
  'Budget',
  'Lodging',
  'Transport',
  'Activities',
].map((header, index) => ({
  id: `trip-${index + 1}`,
  question: `Any preference for the ${header.toLowerCase()}?`,
  header,
  selectionMode: 'none',
  options: [],
}));

export const setupAnswers: ChatQuestionAnswer[] = [
  { questionId: 'database', optionIds: ['postgres'] },
  { questionId: 'features', optionIds: ['search', 'export'], otherText: 'Offline mode' },
  { questionId: 'name', optionIds: [], otherText: 'Pocket Notes' },
];

export const syncQuestion: ChatQuestionItem = {
  id: 'sync',
  question: [
    'How should notes **sync** between devices?',
    '',
    'Both keep working _offline_. Keep in mind:',
    '',
    '- Notes can be large, up to `5 MB` each',
    '- Most readers use **two or three** devices',
    '',
    'Then the app:',
    '',
    '1. Saves on the device first',
    '2. Sends the change when it is back online',
    '',
    'Raw HTML such as <b>this</b> stays text. See [the sync notes](https://example.com/sync).',
  ].join('\n'),
  header: 'Sync',
  selectionMode: 'single',
  options: [
    {
      id: 'merge',
      label: 'Merge edits',
      description: 'Combines edits **line by line**; see [merging](https://example.com/merge).',
      isRecommended: true,
    },
    {
      id: 'latest',
      label: 'Latest wins',
      description: 'Keeps the _most recent_ save and drops the other, with `updatedAt` deciding.',
    },
  ],
};

export const syncNameQuestion: ChatQuestionItem = {
  id: 'sync-name',
  question: 'What should the **sync** setting be called?\n\nFor example _Keep in sync_.',
  header: 'Setting',
  selectionMode: 'none',
  options: [],
};

/** A question whose title runs over several lines, as an assistant often asks. */
export const longQuestion: ChatQuestionItem = {
  id: 'long',
  question: [
    'Before I change the import, should the notes that were edited on two devices while both were offline keep both versions side by side, take the one saved last, or wait for you to choose between them the next time you open the note?',
    '',
    'Most of the conflicts in the sample folder are small: a word or a line changed on each device.',
  ].join('\n'),
  header: 'Conflicts',
  selectionMode: 'single',
  options: [
    {
      id: 'both',
      label: 'Keep both versions',
      description: 'Saves the second version as a copy beside the first.',
      isRecommended: true,
    },
    { id: 'latest', label: 'Take the latest', description: 'Keeps the version saved last.' },
    { id: 'ask', label: 'Ask me each time', description: 'Shows both when the note opens.' },
  ],
};

/** A question that opens with a heading and goes on with a table, a quote and code. */
export const markdownQuestion: ChatQuestionItem = {
  id: 'markdown',
  question: [
    '## Which of these **storage layouts** should the notes folder use, given the sizes below and the way readers open their notes?',
    '',
    '| Layout | Files | Largest |',
    '| --- | ---: | ---: |',
    '| One file per note | 1,240 | `5 MB` |',
    '| One file per folder | 38 | `61 MB` |',
    '',
    '> Readers open one note at a time, and most notes are under `20 kB`.',
    '',
    '```json',
    '{ "layout": "per-note", "index": true }',
    '```',
    '',
    '- _Per note_ keeps each change small',
    '- _Per folder_ keeps the file count low',
  ].join('\n'),
  header: 'Layout',
  selectionMode: 'single',
  options: [
    { id: 'per-note', label: 'One file per note', isRecommended: true },
    { id: 'per-folder', label: 'One file per folder' },
  ],
};

/** A long question that opens with a list, so the whole list is its title. */
export const listQuestion: ChatQuestionItem = {
  id: 'list',
  question: [
    '1. Move the shared notes into the new folder and keep their history, links and comments as they are today',
    '2. Then remove the old folder from every device once each one has synced the move',
  ].join('\n'),
  header: 'Steps',
  selectionMode: 'multiple',
  options: [
    { id: 'first', label: 'Do step 1' },
    { id: 'second', label: 'Do step 2' },
  ],
};

export const longAnswers: ChatQuestionAnswer[] = [
  { questionId: 'long', optionIds: ['both'] },
  { questionId: 'markdown', optionIds: ['per-note'] },
  { questionId: 'list', optionIds: ['first', 'second'] },
];

export const syncAnswers: ChatQuestionAnswer[] = [{ questionId: 'sync', optionIds: ['merge'] }];
