import { cellSelector, expect, test } from './fixtures.js';

const cell = (id: string) => `${cellSelector(id)} .ui-attribution`;

test.describe('Attribution lab', () => {
  test('UIC-ATTRIBUTION-1.1 UIC-ATTRIBUTION-1.2 reads each sentence with its time', async ({
    page,
    lab,
  }) => {
    await lab.open('attribution');
    await expect(page.locator(cell('template=default person=name'))).toHaveText(
      '18 minutes ago by Maria Santos',
    );
    await expect(page.locator(cell('template=edited person=name'))).toHaveText(
      'Edited 18 minutes ago by Maria Santos',
    );
    await expect(page.locator(cell('template=person first person=name'))).toHaveText(
      'Maria Santos commented 18 minutes ago',
    );
    await expect(page.locator(cell('time=yesterday template=default'))).toHaveText(
      'Yesterday by Maria Santos',
    );
    await expect(page.locator(cell('time=yesterday template=edited'))).toHaveText(
      'Edited yesterday by Maria Santos',
    );
    await expect(page.locator(cell('time=absolute template=edited'))).toHaveText(
      'Edited Jan 14, 2026 by Maria Santos',
    );
    await expect(page.locator(cell('time=missing template=edited'))).toHaveText(
      'Edited unknown time by Maria Santos',
    );
    await expect(page.locator(cell('fallback=7 days'))).toHaveText('Yesterday');
    await expect(page.locator(cell('fallback=1 day'))).toHaveText('Apr 19, 2026');
  });

  test('UIC-ATTRIBUTION-1.3 UIC-ATTRIBUTION-1.4 draws the avatar and opens the person card', async ({
    page,
    lab,
  }) => {
    await lab.open('attribution');
    const withAvatar = page.locator(cell('template=default person=avatar'));
    const avatar = withAvatar.locator('.ui-attribution__avatar');
    await expect(avatar).toBeVisible();
    expect((await avatar.boundingBox())?.width).toBe(20);
    const trigger = page
      .locator(cell('template=default person=card'))
      .getByRole('button', { name: 'Maria Santos' });
    await trigger.click();
    const card = page.getByRole('dialog', { name: 'Maria Santos' });
    await expect(card).toContainText('maria@example.com');
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('UIC-ATTRIBUTION-1.2 keeps live times current and previews the author on hover', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('attribution');
    await page.clock.pauseAt(Date.now() + 1000);
    await page.getByRole('button', { name: 'Add a note' }).click();
    const note = page.locator('[data-lab-note="2"]');
    await expect(note).toHaveText('added now by Jon Berg');
    // Step the clock so each render can schedule the next wake on the shared timer.
    for (let step = 0; step < 24; step += 1) await page.clock.runFor(5000);
    await expect(note).toHaveText('added 2 minutes ago by Jon Berg');
    await page.mouse.move(5, 5);
    await note.getByRole('button', { name: 'Jon Berg' }).hover();
    await page.clock.runFor(1000);
    await expect(page.getByRole('dialog', { name: 'Jon Berg' })).toContainText('Field research');
    await page.clock.resume();
  });

  test('UIC-ATTRIBUTION-1.3 centres the avatar on the name and keeps the name on the sentence baseline', async ({
    page,
    lab,
  }) => {
    await lab.open('attribution');
    const attributions = [
      ...['initials', 'picture'].flatMap((avatar) =>
        ['name', 'card'].map((person) => cell(`avatar=${avatar} person=${person}`)),
      ),
      cell('template=default person=avatar'),
      cell('template=person first person=avatar'),
      '[data-lab-note="1"]',
    ];
    for (const selector of attributions) {
      const geometry = await page.locator(selector).evaluate((root) => {
        const avatar = root.querySelector('.ui-attribution__avatar')?.getBoundingClientRect();
        const nameNode = root.querySelector('.ui-attribution__name');
        const name = nameNode?.getBoundingClientRect();
        // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
        const charBottoms = (node: Text) =>
          Array.from(node.data).flatMap((character, index) => {
            if (!character.trim()) return [];
            const range = document.createRange();
            range.setStart(node, index);
            range.setEnd(node, index + 1);
            return [range.getBoundingClientRect()];
          });
        const words: DOMRect[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (node instanceof Text && !node.parentElement?.closest('.ui-attribution__person'))
            words.push(...charBottoms(node));
        }
        const first =
          nameNode?.firstChild instanceof Text ? charBottoms(nameNode.firstChild)[0] : undefined;
        const sameLine = first
          ? words.filter(
              (word) =>
                Math.abs(word.top + word.height / 2 - (first.top + first.height / 2)) <
                first.height / 2,
            )
          : [];
        return {
          centres:
            avatar && name
              ? Math.abs(avatar.top + avatar.height / 2 - (name.top + name.height / 2))
              : Infinity,
          baseline:
            first && sameLine.length > 0
              ? Math.max(...sameLine.map((word) => Math.abs(word.bottom - first.bottom)))
              : Infinity,
          lines: Math.round(
            root.getBoundingClientRect().height /
              Number.parseFloat(getComputedStyle(root).lineHeight),
          ),
        };
      });
      expect(geometry.centres, selector).toBeLessThanOrEqual(1);
      expect(geometry.baseline, selector).toBeLessThanOrEqual(0.5);
      if (selector.includes('avatar=')) expect(geometry.lines, selector).toBeGreaterThan(1);
    }
  });

  test('UIC-ATTRIBUTION-1.6 adds no role and passes axe', async ({ page, lab }) => {
    await lab.open('attribution');
    await expect(page.locator('#lab-root .ui-attribution[role]')).toHaveCount(0);
    await lab.expectAccessible();
  });
});

test.describe('Attribution time zones', () => {
  // A device zone unlike every sample zone, so only the provider and the override decide.
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('UIC-ATTRIBUTION-1.2 reads the time in its own zone and drops the tooltip when asked', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1280, height: 4000 });
    await lab.open('attribution');
    const demo = page.locator('[data-lab-demo="attribution-zones"]');
    const edited = demo.locator('[data-lab-zone-row="instant"]');
    const due = demo.locator('[data-lab-zone-row="date"]');
    const tooltip = page.locator('[role="tooltip"]:not([data-exiting])');

    await expect(edited).toHaveText('Edited yesterday by Maria Santos');
    await expect(due).toHaveText('Due yesterday, set by Maria Santos');
    await page.mouse.move(5, 5);
    await edited.locator('time').hover();
    await expect(tooltip).toHaveText(/^Apr 19, 2026, 10:00\sPM$/);

    await page.mouse.move(5, 5);
    await demo
      .getByRole('radiogroup', { name: 'Provider time zone' })
      .getByRole('radio', { name: 'London' })
      .click();
    await expect(edited).toHaveText('Edited 2 days ago by Maria Santos');
    await expect(due).toHaveText('Due 2 days ago, set by Maria Santos');
    await edited.locator('time').hover();
    await expect(tooltip).toHaveText(/^Apr 19, 2026, 11:00\sPM$/);

    await page.mouse.move(5, 5);
    await demo
      .getByRole('radiogroup', { name: 'Override time zone' })
      .getByRole('radio', { name: 'Los Angeles' })
      .click();
    await expect(demo.locator('[data-lab-output="zone"]')).toHaveText('America/Los_Angeles');
    await expect(edited).toHaveText('Edited yesterday by Maria Santos');
    await edited.locator('time').hover();
    await expect(tooltip).toHaveText(/^Apr 19, 2026, 3:00\sPM$/);
    await expect(edited.locator('time')).toHaveAttribute('tabindex', '0');

    await page.mouse.move(5, 5);
    await demo.getByRole('switch', { name: 'Show the time tooltip' }).press('Space');
    await expect(edited.locator('time')).not.toHaveAttribute('tabindex');
    await edited.locator('time').hover();
    await expect(tooltip).toHaveCount(0);
    await lab.expectAccessible('[data-lab-demo="attribution-zones"]');
  });
});
