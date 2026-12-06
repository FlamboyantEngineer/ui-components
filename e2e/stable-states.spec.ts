import { expect, familySelector, test } from './fixtures.js';

/**
 * Labs whose state matrices show one value through every state, so each cell of a row of states
 * must keep the size of the first. Each lab names the states whose cells show other content, and
 * the matrices whose axes vary the content. The editor field matrix is scoped to its JSON family;
 * its embedded surface examples vary diagnostic content and were not part of this field contract.
 */
const labs = new Map<
  string,
  { contentStates?: string[]; contentAxes?: string[]; matrixSelector?: string }
>([
  ['button', {}],
  ['boolean-field', {}],
  ['color-field', {}],
  ['date-time-field', { matrixSelector: `${familySelector('stable')} table[data-lab-matrix]` }],
  ['field', {}],
  ['inline-edit', {}],
  [
    'code-editor',
    {
      contentStates: ['read-only'],
      matrixSelector: `${familySelector('json')} table[data-lab-matrix]`,
    },
  ],
  ['link', { contentStates: ['new tab'] }],
  ['load-more', {}],
  ['number-field', {}],
  ['pin-input', {}],
  ['choice-group', {}],
  ['relative-date-field', {}],
  ['select-field', { contentAxes: ['mode'] }],
  ['text-field', {}],
  ['tooltip', {}],
]);

for (const [
  name,
  { contentStates = [], contentAxes = [], matrixSelector = 'table[data-lab-matrix]' },
] of labs) {
  test(`UIC-LABS-3.6 ${name} keeps its size through its states`, async ({ page, lab }) => {
    await lab.open(name);
    const shifts = await page.locator(matrixSelector).evaluateAll(
      (tables, skip) =>
        tables.flatMap((table) => {
          const axes = (table.getAttribute('data-lab-matrix') ?? '').split(' ');
          if (!axes.includes('state') || axes.some((axis) => skip.axes.includes(axis))) return [];
          const rows = new Map<string, { state: string; width: number; height: number }[]>();
          for (const cell of table.querySelectorAll('td[data-lab-cell]')) {
            const address = cell.getAttribute('data-lab-cell') ?? '';
            const state = /(?:^| )state=(.+?)(?= \w+=|$)/.exec(address)?.[1] ?? '';
            const box = cell.firstElementChild?.getBoundingClientRect();
            if (!box || skip.states.includes(state)) continue;
            const key = address.replace(`state=${state}`, '').trim();
            const { width, height } = box;
            rows.set(key, [...(rows.get(key) ?? []), { state, width, height }]);
          }
          // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
          const size = ({ width, height }: { width: number; height: number }) =>
            `${Math.round(width)}x${Math.round(height)}`;
          return [...rows].flatMap(([key, [first, ...cells]]) =>
            first
              ? cells
                  .filter(
                    (cell) =>
                      Math.abs(cell.width - first.width) > 1 ||
                      Math.abs(cell.height - first.height) > 1,
                  )
                  .map(
                    (cell) =>
                      `${key}: ${first.state} ${size(first)} -> ${cell.state} ${size(cell)}`,
                  )
              : [],
          );
        }),
      { states: contentStates, axes: contentAxes },
    );
    expect(shifts, 'state cells that change size').toEqual([]);
  });
}
