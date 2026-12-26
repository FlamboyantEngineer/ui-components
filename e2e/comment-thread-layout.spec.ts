import { expect, test } from './fixtures.js';

test.describe('Comment Thread in a host', () => {
  for (const stylesheet of ['reference', 'shadcn']) {
    test(`UIC-COMMENT-THREAD-1.8 UIC-COMMENT-THREAD-3.4 keeps wide code inside a narrow ${stylesheet} thread`, async ({
      page,
      lab,
    }) => {
      await lab.open('comment-thread', {
        section: ['Collapsible threads', 'Block Markdown'],
        stylesheet,
      });
      const thread = page.getByRole('group', { name: 'Shipment' });
      const code = thread.locator('pre');
      await expect(code).toContainText('Refrigerate on arrival');
      await expect(async () => {
        const width = await thread.evaluate((node) => node.clientWidth);
        expect(width).toBeLessThanOrEqual(320);
        expect(await thread.evaluate((node) => node.scrollWidth)).toBe(width);
        expect(await code.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
      }).toPass();
      await expect(code).toHaveAttribute('tabindex', '0');
      await code.press('ArrowRight');
      await expect.poll(() => code.evaluate((node) => node.scrollLeft)).toBeGreaterThan(0);
      const shortCode = page.locator('[data-lab-thread="block-markdown"] pre');
      await expect(shortCode).toBeVisible();
      await expect(shortCode).not.toHaveAttribute('tabindex');
    });
  }

  test('UIC-COMMENT-THREAD-1.19 keeps the thread collapsed when reading a mention preview', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Collapsible threads' });
    const thread = page.locator('[data-lab-thread="collapsible-labels"]');
    await expect(thread).toHaveAttribute('data-collapsed', 'true');
    await thread.getByRole('button', { name: 'Jon Berg' }).click();
    await page.getByRole('dialog').getByText('Away').click();
    await page.keyboard.press('Escape');
    await expect(thread).toHaveAttribute('data-collapsed', 'true');
    await thread.getByText('new labels').click();
    await expect(thread.getByRole('article')).toBeVisible();
  });

  test('UIC-COMMENT-THREAD-1.3 UIC-COMMENT-THREAD-1.9 UIC-COMMENT-THREAD-1.18 UIC-COMMENT-THREAD-1.19 excludes hidden inputs from validation and submission', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Collapsible threads' });
    const form = page.getByRole('form', { name: 'Packing list' });
    const include = form.getByRole('switch', { name: 'Include delivery note' });
    const note = form.getByRole('textbox', { name: 'Delivery note' });
    const save = form.getByRole('button', { name: 'Save packing list' });
    const result = form.locator('[data-lab-output="Saved note"]');
    await save.click();
    await expect(note).toBeFocused();
    await include.press('Space');
    await save.click();
    await expect(result).toHaveText('No note');
    await include.press('Space');
    await note.fill('Keep chilled');
    await save.click();
    await expect(result).toHaveText('Keep chilled');
    await form.getByRole('button', { name: 'Collapse' }).press('Enter');
    await save.click();
    await expect(result).toHaveText('No note');
    await form.getByRole('button', { name: 'Expand' }).press('Enter');
    await expect(note).toHaveValue('Keep chilled');
    await save.click();
    await expect(result).toHaveText('Keep chilled');
    await form.getByRole('button', { name: 'Resolve' }).click();
    await save.click();
    await expect(result).toHaveText('No note');
    await form.getByRole('button', { name: 'Reopen' }).click();
    await expect(note).toHaveValue('Keep chilled');
  });

  test('UIC-COMMENT-THREAD-1.19 returns focus to the toggle when the host collapses a focused editor', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Collapsible threads' });
    const form = page.getByRole('form', { name: 'Packing list' });
    const note = form.getByRole('textbox', { name: 'Delivery note' });
    await note.fill('Keep chilled');
    await note.press('Escape');
    await expect(form.getByRole('button', { name: 'Expand' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(note).toHaveValue('Keep chilled');
  });

  test('UIC-COMMENT-THREAD-1.8 UIC-ANNOTATION-LAYER-2.3 keeps arrow navigation after clicking comment text', async ({
    page,
    lab,
  }) => {
    await lab.open('annotation-layer');
    const demo = page.locator('[data-lab-demo="live"]');
    const cards = demo.locator('.ui-annotation-layer__card');
    await cards.first().locator('.ui-comment-thread-reply__body').click();
    await expect(cards.first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(cards.nth(1)).toBeFocused();
    await expect(demo.locator('[data-lab-current]')).toHaveText('butter');
  });
});
