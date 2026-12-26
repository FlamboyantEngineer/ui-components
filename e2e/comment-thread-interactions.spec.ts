import { expect, test } from './fixtures.js';

test.describe('Comment Thread interactions', () => {
  test('UIC-COMMENT-THREAD-2.3 keeps edits made while a save is pending', async ({ page, lab }) => {
    await lab.open('comment-thread', { section: 'Save and delete' });
    const thread = page.locator('[data-lab-thread="mutations"]');
    await thread.getByRole('button', { name: 'Comment actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = thread.getByRole('textbox', { name: 'Edit comment' });
    await editor.fill('Fresh pears');
    await editor.press('ControlOrMeta+Enter');
    const finish = page.getByRole('button', { name: 'Finish save' });
    await expect(finish).toBeVisible();
    const next = '    Fresh pears and figs  ';
    await editor.fill(next);
    await finish.click();
    await expect(finish).toHaveCount(0);
    await expect(editor).toHaveValue(next);

    await editor.press('ControlOrMeta+Enter');
    await finish.click();
    await expect(editor).toHaveCount(0);
    await expect(thread.locator('.ui-comment-thread-reply__body')).toHaveJSProperty(
      'textContent',
      next,
    );
  });

  test('UIC-COMMENT-THREAD-2.4 disables a pending immediate deletion and offers a retry after failure', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Save and delete' });
    const thread = page.locator('[data-lab-thread="mutations"]');
    const menu = thread.getByRole('button', { name: 'Comment actions' });
    const remove = page.getByRole('menuitem', { name: 'Delete' });
    await menu.click();
    await remove.click();
    await expect(page.getByRole('button', { name: 'Fail delete' })).toBeVisible();
    await menu.click();
    await expect(remove).toBeDisabled();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Fail delete' }).click();
    await expect(thread.getByRole('alert')).toHaveText('The action could not be completed.');
    await menu.click();
    await remove.click();
    await expect(thread.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button', { name: 'Finish delete' }).click();
    await expect(thread.getByRole('article')).toHaveCount(0);
  });

  test('UIC-COMMENT-THREAD-1.5 keeps an active edit visible when a new reply pushes it past the limit', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Live' });
    await page.getByRole('switch', { name: 'Show only the latest two replies' }).press('Space');
    const thread = page.locator('[data-lab-thread="live"]');
    const own = thread.getByRole('article', { name: 'Maria Santos' }).first();
    await own.getByRole('button', { name: 'Comment actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = own.getByRole('textbox', { name: 'Edit comment' });
    await editor.fill('Monday or Tuesday.');
    const reply = thread.getByRole('textbox', { name: 'Reply' });
    await reply.fill('The pears are ready.');
    await reply.press('ControlOrMeta+Enter');
    await expect(thread.getByRole('article').last()).toContainText('The pears are ready.');
    await expect(editor).toBeVisible();
    await expect(editor).toHaveValue('Monday or Tuesday.');
  });

  test('UIC-COMMENT-THREAD-1.15 routes actions with the same key to the comment or thread', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Header controls and menu' });
    const thread = page.locator('[data-lab-thread="menu"]');
    const menu = thread.getByRole('button', { name: 'More actions' });
    const copyComment = page.getByRole('menuitem', { name: 'Copy comment link' });
    const output = page.locator('[data-lab-output="header-action"]');
    await menu.click();
    await expect(copyComment).toBeDisabled();
    await page.getByRole('menuitem', { name: 'Copy link' }).click();
    await expect(output).toHaveText('copy-link');

    await page.getByRole('button', { name: 'Select the second thread' }).click();
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toBeVisible();
    await menu.click();
    await copyComment.click();
    await expect(output).toHaveText('copy-link on opening comment');
  });

  test('UIC-COMMENT-THREAD-1.19 UIC-COMMENT-THREAD-2.3 opens a collapsed editor from the header and returns focus on cancel', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Header controls and menu' });
    const thread = page.locator('[data-lab-thread="menu"]');
    await thread.getByText('Delivery details').click();
    await expect(thread.getByText('Refrigerate on arrival.')).toBeVisible();
    await expect(thread).toHaveAttribute('data-collapsed', 'true');
    const menu = thread.getByRole('button', { name: 'More actions' });
    await menu.press('Enter');
    await page.getByRole('menuitem', { name: 'Edit' }).press('Enter');
    const editor = thread.getByRole('textbox', { name: 'Edit comment' });
    await expect(editor).toBeFocused();
    await editor.press('Escape');
    await expect(menu).toBeFocused();
    await expect(thread.getByText('Ship the samples by Friday?')).toBeVisible();
  });

  test('UIC-COMMENT-THREAD-1.18 UIC-COMMENT-THREAD-3.1 loads the selected thread’s mention editor on focus', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Collapsible threads' });
    const demo = page.locator('[data-lab-demo="collapsible"]');
    const thread = demo.locator('[data-lab-thread="collapsible-labels"]');
    await demo.getByRole('button', { name: 'Marker 2' }).click();
    const reply = thread.getByRole('textbox', { name: 'Reply' });
    await expect(reply).toHaveAttribute('rows', '1');
    await expect(thread.getByRole('button', { name: 'Reply' })).toBeHidden();
    await reply.click();
    await expect(thread.locator('.ui-message-composer [role="textbox"]')).toBeFocused();
    await page.keyboard.type('@jo');
    await expect(page.getByRole('option', { name: /Jon Berg/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await thread.getByRole('button', { name: 'Reply' }).click();
    await expect(demo.locator('output')).toHaveText('@[Jon Berg](jon)');
  });
});
