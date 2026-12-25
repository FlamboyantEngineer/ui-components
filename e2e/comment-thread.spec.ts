import { cellSelector, expect, test } from './fixtures.js';

const cell = (id: string) => `${cellSelector(id)} .ui-comment-thread`;

/** Where the bar at a thread's start stands, and its color. */
function readBar(thread: Element) {
  const bar = getComputedStyle(thread, '::before');
  const { width, left, top, bottom, backgroundColor } = bar;
  return { width, left, top, bottom, backgroundColor };
}

test.describe('Comment Thread lab', () => {
  test('UIC-COMMENT-THREAD-1.1 UIC-COMMENT-THREAD-1.4 UIC-COMMENT-THREAD-1.6 draws each state', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'States' });
    const open = page.locator(cell('thread=open mode=interactive'));
    await expect(open).toHaveAttribute('data-selected', 'true');
    await expect(open.locator('blockquote')).toHaveText('Ship the tasting samples by Friday');
    await expect(open.getByRole('article')).toHaveCount(2);
    await expect(open.getByRole('article', { name: 'Jon Berg' })).toContainText('3 hours ago');
    await expect(open.getByRole('article', { name: 'Maria Santos' })).toContainText('Edited');
    await expect(open.getByRole('textbox', { name: 'Reply' })).toBeVisible();
    await expect(open.getByRole('button', { name: 'Resolve' })).toBeVisible();

    const fresh = page.locator(cell('thread=new mode=interactive'));
    await expect(fresh.getByRole('list')).toHaveCount(0);
    await expect(fresh.getByRole('textbox', { name: 'Add a comment' })).toBeVisible();

    const resolved = page.locator(cell('thread=resolved mode=interactive'));
    await expect(resolved).toHaveAttribute('data-resolved', 'true');
    await expect(resolved.locator('.ui-comment-thread__status')).toHaveText('Resolved');
    await expect(resolved.getByRole('textbox')).toHaveCount(0);
    await expect(resolved.getByRole('button', { name: 'Reopen' })).toBeVisible();

    const readOnly = page.locator(cell('thread=open mode=read-only'));
    await expect(readOnly).toHaveAttribute('data-readonly', 'true');
    await expect(readOnly.getByRole('textbox')).toHaveCount(0);
    await expect(readOnly.getByRole('button', { name: 'Comment actions' })).toHaveCount(0);
    await expect(readOnly.getByRole('button', { name: 'Resolve' })).toHaveCount(0);
  });

  test('UIC-COMMENT-THREAD-1.5 reveals the hidden replies of a long thread', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Long thread' });
    const thread = page.locator('[data-lab-thread="long"]');
    await expect(thread.getByRole('article')).toHaveCount(3);
    await thread.getByRole('button', { name: 'Show 4 more replies' }).click();
    await expect(thread.getByRole('article')).toHaveCount(7);
    await expect(thread.getByRole('listitem').nth(1)).toBeFocused();
    await expect(thread.getByRole('listitem').nth(1)).toContainText('Bananas are on the list.');
  });

  test('UIC-COMMENT-THREAD-1.2 UIC-COMMENT-THREAD-1.7 UIC-COMMENT-THREAD-1.4 UIC-COMMENT-THREAD-1.9 replies, reports a failure and resolves', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Live' });
    const thread = page.locator('[data-lab-thread="live"]');
    const box = thread.getByRole('textbox', { name: 'Reply' });
    await box.fill('I will bring the figs.');
    await box.press('ControlOrMeta+Enter');
    await expect(thread.getByRole('article')).toHaveCount(4);
    await expect(thread.getByRole('article').last()).toContainText('I will bring the figs.');
    await expect(box).toHaveValue('');

    await page.getByRole('switch', { name: 'Fail the next reply' }).focus();
    await page.keyboard.press('Space');
    await box.fill('This one fails');
    await thread.getByRole('button', { name: 'Reply' }).click();
    await expect(thread.getByRole('alert')).toHaveText(/could not be posted/);
    await expect(box).toHaveValue('This one fails');

    // While the failure switch is on, resolving fails too: pending, then still open.
    const resolve = thread.getByRole('button', { name: 'Resolve' });
    await resolve.click();
    await expect(resolve).toHaveAttribute('data-pending', 'true');
    await expect(resolve).not.toHaveAttribute('data-pending');
    await expect(thread).not.toHaveAttribute('data-resolved');
    await page.getByRole('switch', { name: 'Fail the next reply' }).focus();
    await page.keyboard.press('Space');
    await resolve.click();
    await expect(page.locator('[data-lab-output="action"]')).toHaveText('resolved');
    await expect(thread).toHaveAttribute('data-resolved', 'true');
    await expect(thread.getByRole('textbox')).toHaveCount(0);
    await thread.getByRole('button', { name: 'Reopen' }).click();
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toBeVisible();
    await expect(box).toHaveValue('This one fails');
  });

  test('UIC-COMMENT-THREAD-2.2 UIC-COMMENT-THREAD-2.3 UIC-COMMENT-THREAD-2.4 edits, deletes and runs actions', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Live' });
    const thread = page.locator('[data-lab-thread="live"]');
    const own = thread.getByRole('article', { name: 'Maria Santos' });
    const menu = own.getByRole('button', { name: 'Comment actions' });
    await menu.click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = own.getByRole('textbox', { name: 'Edit comment' });
    await expect(editor).toBeFocused();
    await expect(editor).toHaveValue('Monday works for the kitchen.');
    await editor.fill('Monday works for everyone.');
    await editor.press('ControlOrMeta+Enter');
    await expect(own.locator('.ui-comment-thread-reply__body')).toHaveText(
      'Monday works for everyone.',
    );
    await expect(menu).toBeFocused();

    await thread
      .getByRole('article', { name: 'Jon Berg' })
      .getByRole('button', { name: 'Comment actions' })
      .click();
    await expect(page.getByRole('menuitem')).toHaveText(['Copy link']);
    await page.getByRole('menuitem', { name: 'Copy link' }).click();
    await expect(page.locator('[data-lab-output="action"]')).toHaveText('copy-link on comment 1');

    await menu.click();
    await expect(page.getByRole('menuitem')).toHaveText(['Edit', 'Delete', 'Copy link']);
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Delete comment' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(thread.getByRole('article', { name: 'Maria Santos' })).toHaveCount(0);
  });

  test('UIC-COMMENT-THREAD-2.3 UIC-COMMENT-THREAD-2.7 keeps a failed edit and ends an edit whose permission goes', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Live' });
    const thread = page.locator('[data-lab-thread="live"]');
    const own = thread.getByRole('article', { name: 'Maria Santos' });
    const menu = own.getByRole('button', { name: 'Comment actions' });
    await page.getByRole('switch', { name: 'Fail the next reply' }).focus();
    await page.keyboard.press('Space');
    await menu.click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = own.getByRole('textbox', { name: 'Edit comment' });
    await editor.fill('Monday or Tuesday.');
    await own.getByRole('button', { name: 'Save' }).click();
    await expect(own.getByRole('button', { name: 'Save' })).toHaveAttribute('data-pending', 'true');
    await expect(own.getByRole('alert')).toHaveText('The change could not be saved. Try again.');
    await expect(editor).toHaveValue('Monday or Tuesday.');

    const allow = page.getByRole('switch', { name: 'Allow changing my comments' });
    await allow.focus();
    await page.keyboard.press('Space');
    await expect(editor).toHaveCount(0);
    await expect(own.locator('.ui-comment-thread-reply__body')).toHaveText(
      'Monday works for the kitchen.',
    );
    await page.keyboard.press('Space');
    await expect(own.getByRole('textbox')).toHaveCount(0);
  });

  test('UIC-COMMENT-THREAD-2.1 reacts and renders caller content', async ({ page, lab }) => {
    await lab.open('comment-thread', { section: ['Live', 'Caller content'] });
    const first = page.locator('[data-lab-thread="live"]').getByRole('article').first();
    await first.getByRole('button', { name: '👍 1, reacted by Lena Ortiz' }).click();
    await expect(
      first.getByRole('button', { name: '👍 2, reacted by Maria Santos and Lena Ortiz' }),
    ).toHaveAttribute('aria-pressed', 'true');

    const caller = page.locator('[data-lab-thread="caller"]');
    await expect(caller.locator('.ui-comment-thread-reply__body strong')).toHaveText('bold');
    await expect(caller.getByRole('textbox', { name: 'Reply in Markdown' })).toBeVisible();
    await caller.getByRole('button', { name: 'Comment actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await caller.getByRole('textbox', { name: 'Edit Markdown' }).fill('Now **urgent**.');
    await caller.getByRole('button', { name: 'Update' }).click();
    await expect(caller.locator('.ui-comment-thread-reply__body strong')).toHaveText('urgent');
  });

  test('UIC-COMMENT-THREAD-2.1 reads times against the caller clock', async ({ page, lab }) => {
    await lab.open('comment-thread', { section: 'Frozen clock' });
    const week = page.locator(`${cellSelector('fallback=7 days')} .ui-comment-thread-reply__time`);
    await expect(week).toHaveText(['12 minutes ago', '3 days ago']);
    const day = page.locator(`${cellSelector('fallback=1 day')} .ui-comment-thread-reply__time`);
    await expect(day.last()).toHaveText(/^Apr 17, 2026/);
  });

  test('UIC-COMMENT-THREAD-1.3 UIC-COMMENT-THREAD-2.3 replies and edits with mentions, emoji and reactions', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Mentions, emoji and reactions' });
    const thread = page.locator('[data-lab-thread="mentions"]');
    const box = thread.getByRole('textbox', { name: 'Reply' });
    await box.click();
    await page.keyboard.type('Thanks @Ma');
    await expect(page.getByRole('option', { name: /Maria Santos/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await page.keyboard.type('will do ');
    await thread.getByRole('button', { name: 'Insert emoji' }).click();
    await page
      .getByRole('dialog', { name: 'Emoji picker' })
      .getByRole('row', { name: 'grinning face' })
      .first()
      .click();
    await expect(box).toContainText('😀');
    await thread.getByRole('button', { name: 'Send' }).click();
    const posted = thread.getByRole('article').last();
    await expect(posted).toContainText('Thanks Maria Santos will do 😀');
    await expect(posted.locator('.ui-chat-parts__token[data-kind="mention"]')).toHaveText(
      'Maria Santos',
    );
    // The edit starts from the comment's mentions and keeps them.
    await posted.getByRole('button', { name: 'Comment actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = thread.getByRole('textbox', { name: 'Edit comment' });
    await expect(editor.locator('.ui-composer-pill, [data-kind="mention"]').first()).toContainText(
      'Maria Santos',
    );
    await editor.press('End');
    await page.keyboard.type(' today');
    await page.keyboard.press('Enter');
    await expect(posted).toContainText('Thanks Maria Santos will do 😀 today');
    await expect(posted).toContainText('Edited');
    await expect(posted.locator('.ui-chat-parts__token[data-kind="mention"]')).toHaveText(
      'Maria Santos',
    );
    // A new reaction counts one, and pressing it again takes it back.
    await posted.getByRole('button', { name: 'Add reaction' }).click();
    await page
      .getByRole('dialog', { name: 'Emoji picker' })
      .getByRole('row', { name: 'grinning face' })
      .first()
      .click();
    const reaction = posted.getByRole('button', { name: /^😀 1/ });
    await expect(reaction).toHaveAttribute('aria-pressed', 'true');
    await reaction.click();
    await expect(posted.getByRole('button', { name: /^😀/ })).toHaveCount(0);
    await lab.expectAccessible('[data-lab-thread="mentions"]');
  });

  test('UIC-COMMENT-THREAD-2.1 lines the bodies up under the names in a compact thread', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: ['Live', 'Mentions, emoji and reactions'] });
    for (const name of ['live', 'mentions']) {
      const layout = await page.locator(`[data-lab-thread="${name}"]`).evaluate((thread) => {
        const articles = [...thread.querySelectorAll('article')];
        const offsets = articles.map((article) => {
          const nameBox = article.querySelector('.ui-user-identity__name')?.getBoundingClientRect();
          const body = article.querySelector('.ui-comment-thread-reply__body');
          const range = document.createRange();
          if (body) range.selectNodeContents(body);
          const text = range.getClientRects()[0];
          return Math.abs((text?.left ?? 0) - (nameBox?.left ?? 0));
        });
        const gaps = articles
          .slice(1)
          .map(
            (article, index) =>
              article.getBoundingClientRect().top -
              (articles[index]?.getBoundingClientRect().bottom ?? 0),
          );
        const composer = thread.querySelector('.ui-comment-thread__composer');
        const field = composer?.querySelector('.ui-field, .ui-message-composer');
        return {
          offset: Math.max(...offsets),
          gap: Math.max(0, ...gaps),
          composerFill:
            (field?.getBoundingClientRect().width ?? 0) /
            (composer?.getBoundingClientRect().width ?? 1),
        };
      });
      expect(layout.offset, name).toBeLessThan(1.5);
      expect(layout.gap, name).toBeLessThanOrEqual(10);
      expect(layout.composerFill, name).toBeGreaterThan(0.99);
    }
  });

  test('UIC-COMMENT-THREAD-1.4 UIC-COMMENT-THREAD-1.10 resolves from an icon button and indents every reply whole', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Icon resolve and indented replies' });
    const thread = page.locator('[data-lab-thread="indented"]');
    const flat = page.locator('[data-lab-thread="flat"]');
    const resolve = thread.getByRole('button', { name: 'Resolve' });
    await resolve.focus();
    // A keyboard focus shows the tooltip.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(resolve).toBeFocused();
    await expect(
      page.locator('.ui-tooltip:not([data-exiting])', { hasText: 'Resolve' }),
    ).toBeVisible();
    await resolve.click();
    await expect(thread).toHaveAttribute('data-resolved', 'true');
    await thread.getByRole('button', { name: 'Reopen' }).click();
    await expect(thread).not.toHaveAttribute('data-resolved');

    const left = (locator: typeof thread) =>
      locator.evaluate((element) => element.getBoundingClientRect().left);
    const articles = thread.getByRole('article');
    const opening = await left(articles.first());
    const indent = (await left(articles.nth(1))) - opening;
    expect(indent).toBeGreaterThan(20);
    expect(
      (await left(flat.getByRole('article').nth(1))) -
        (await left(flat.getByRole('article').first())),
    ).toBe(0);
    await thread.getByRole('button', { name: 'Show 2 more replies' }).click();
    await expect(articles).toHaveCount(5);
    for (const index of [1, 2, 3, 4]) {
      expect((await left(articles.nth(index))) - opening).toBe(indent);
    }
    await expect(thread.getByRole('listitem').nth(1)).toBeFocused();
  });
});

test.describe('Comment Thread reply time zones', () => {
  test.use({ timezoneId: 'Asia/Tokyo' });

  test('UIC-COMMENT-THREAD-2.1 a reply reads its time in its own zone over the provider', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Reply time zones' });
    const demo = page.locator('[data-lab-demo="reply-zones"]');
    const inherited = demo.locator(
      '[data-lab-zone-reply="inherited"] .ui-comment-thread-reply__time',
    );
    const override = demo.locator(
      '[data-lab-zone-reply="override"] .ui-comment-thread-reply__time',
    );
    await demo
      .getByRole('radiogroup', { name: 'Provider time zone' })
      .getByRole('radio', { name: 'London' })
      .click();
    await expect(inherited).toHaveText('2 days ago');
    await expect(override).toHaveText('2 days ago');
    await demo
      .getByRole('radiogroup', { name: 'Override time zone' })
      .getByRole('radio', { name: 'Los Angeles' })
      .click();
    await expect(inherited).toHaveText('2 days ago');
    await expect(override).toHaveText('Yesterday');
    await lab.expectAccessible('[data-lab-demo="reply-zones"]');
  });
  test('UIC-COMMENT-THREAD-3.1 UIC-COMMENT-THREAD-3.2 replies and edits with built-in mentions', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Built-in mentions' });
    const thread = page.locator('[data-lab-thread="built-in-mentions"]');
    const first = thread.getByRole('article').first();
    await first.getByRole('button', { name: 'Lena Ortiz' }).click();
    await expect(page.getByRole('dialog').getByText('Busy')).toBeVisible();
    await page.keyboard.press('Escape');
    const box = thread.getByRole('textbox', { name: 'Reply' });
    await box.click();
    await page.keyboard.type('On it @jo');
    await expect(page.getByRole('option', { name: /Jon Berg/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+Enter');
    const posted = thread.getByRole('article').last();
    await expect(posted.locator('.ui-comment-text__mention')).toHaveText('Jon Berg');
    await expect(posted).toContainText('On it Jon Berg');
    await posted.getByRole('button', { name: 'Comment actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const editor = thread.getByRole('textbox', { name: 'Edit comment' });
    await expect(editor.locator('.ui-message-composer__pill')).toHaveText('Jon Berg');
    await page.keyboard.type('today');
    await thread.getByRole('button', { name: 'Save' }).click();
    await expect(posted).toContainText('Edited');
    await expect(posted.locator('.ui-comment-text__mention')).toHaveText('Jon Berg');
    await lab.expectAccessible('[data-lab-thread="built-in-mentions"]');
  });

  test('UIC-COMMENT-THREAD-1.19 collapses whole threads and expands the selected one', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Collapsible threads' });
    const demo = page.locator('[data-lab-demo="collapsible"]');
    const thread = demo.locator('[data-lab-thread="collapsible-samples"]');
    const toggle = thread.getByRole('button', { name: 'Expand' });
    await expect(thread).toHaveAttribute('data-collapsed', 'true');
    await expect(thread.getByText('Monday works for the kitchen.')).toBeHidden();
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(thread.getByText('Monday works for the kitchen.')).toBeVisible();
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toBeHidden();
    await thread.locator('.ui-comment-thread__quote strong').click();
    await expect(thread).toHaveAttribute('data-collapsed', 'true');
    await demo.getByRole('button', { name: 'Marker 1' }).click();
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toBeVisible();
    await expect(demo).toContainText('Expanded: samples');
    await thread.getByRole('textbox', { name: 'Reply' }).fill('Keep me');
    await thread.getByRole('button', { name: 'Collapse' }).press('Space');
    await thread.getByRole('button', { name: 'Expand' }).press('Space');
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toHaveValue('Keep me');
    const collapsible = demo.getByRole('switch', { name: 'Allow collapsing threads' });
    await collapsible.press('Space');
    await expect(thread.getByRole('button', { name: 'Collapse' })).toHaveCount(0);
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toHaveValue('Keep me');
    await collapsible.press('Space');
    await expect(thread.getByRole('button', { name: 'Collapse' })).toBeVisible();
    await expect(thread.getByRole('textbox', { name: 'Reply' })).toHaveValue('Keep me');
    await lab.expectAccessible('[data-lab-demo="collapsible"]');
  });

  test('UIC-COMMENT-THREAD-3.3 reads inline Markdown around mention chips', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Inline Markdown' });
    const demo = page.locator('[data-lab-demo="markdown-comment"]');
    const markdown = demo.locator('.ui-comment-text[data-format="markdown-inline"]');
    await expect(markdown.locator('strong')).toHaveText('Ask Jon Berg');
    await expect(markdown.locator('code')).toHaveText('@[Lena Ortiz](lena)');
    await expect(markdown.getByRole('link', { name: /the recipe/ })).toHaveAttribute(
      'href',
      'https://example.com/recipe',
    );
    await expect(markdown).toContainText('<b>raw</b> stays text.');
    await expect(markdown).toContainText('Keep @[Maria](maria) literal.');
    await expect(markdown.getByRole('link')).toHaveCount(1);
    await markdown.getByRole('button', { name: 'Jon Berg' }).click();
    await expect(page.getByRole('dialog')).toContainText('Jon Berg');
    await page.keyboard.press('Escape');
    await expect(demo.locator('.ui-comment-text[data-format="plain"]')).toContainText(
      '**Ask Jon Berg**',
    );
    await lab.expectAccessible('[data-lab-demo="markdown-comment"]');
  });

  test('UIC-COMMENT-THREAD-3.4 UIC-COMMENT-THREAD-3.5 reads block Markdown and draws a reply written in it', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Block Markdown' });
    const thread = page.locator('[data-lab-thread="block-markdown"]');
    const first = thread.locator('.ui-comment-text[data-format="markdown"]').first();
    await expect(first.locator('ol > li').first()).toContainText('Taste the pear sauce');
    await expect(first.getByRole('checkbox', { name: 'Jars washed' })).toBeChecked();
    await expect(thread.locator('.ui-comment-text blockquote')).toHaveText(
      'The sauce is a little thin.',
    );
    await expect(thread.getByRole('cell', { name: '24' })).toBeVisible();
    await expect(thread.locator('pre code')).toContainText('ask: @[Jon Berg](jon)');
    await thread.getByRole('textbox', { name: 'Reply' }).click();
    await page.keyboard.type('- one');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('- two');
    await thread.getByRole('button', { name: 'Reply' }).click();
    const posted = thread.locator('.ui-comment-text[data-format="markdown"]').last();
    await expect(posted.locator('ul > li')).toHaveText(['one', 'two']);
    await lab.expectAccessible('[data-lab-thread="block-markdown"]');
  });

  test('UIC-COMMENT-THREAD-1.12 shows posting, typing and failed replies as activity rows', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('comment-thread', { section: 'Activity rows' });
    const demo = page.locator('[data-lab-demo="activity"]');
    const rows = demo.locator('.ui-comment-thread__activity-item');
    await demo.getByText('Jon is typing').click();
    await expect(rows).toHaveText(['Jon Berg is typing…']);
    await demo.getByRole('textbox', { name: 'Reply' }).fill('Monday it is.');
    await demo.getByRole('button', { name: 'Reply' }).click();
    await expect(rows.first()).toHaveAttribute('data-kind', 'pending');
    await expect(demo.locator('.ui-comment-thread__activity-status')).toHaveText(
      'Posting your reply… Jon Berg is typing…',
    );
    await page.clock.runFor(1000);
    await expect(rows.last()).toHaveAttribute('data-kind', 'error');
    await lab.expectAccessible('[data-lab-demo="activity"]');
    await demo.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(rows.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.clock.runFor(1000);
    await expect(demo.getByRole('article')).toHaveCount(2);
    await expect(rows).toHaveText(['Jon Berg is typing…']);
    await expect(demo.getByRole('textbox', { name: 'Reply' })).toBeFocused();
  });

  test('UIC-COMMENT-THREAD-1.13 highlights a comment and scrolls it into view', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread', { section: 'Highlighted comment' });
    const demo = page.locator('[data-lab-demo="highlight"]');
    const panel = demo.locator('[data-lab-panel="highlight"]');
    const item = demo.locator('.ui-comment-thread__item[data-highlighted]');
    const expectInPanel = () =>
      expect(async () => {
        const [itemBox, panelBox] = [await item.boundingBox(), await panel.boundingBox()];
        expect(itemBox && panelBox && itemBox.y >= panelBox.y - 1).toBe(true);
        expect(
          itemBox && panelBox && itemBox.y + itemBox.height <= panelBox.y + panelBox.height + 1,
        ).toBe(true);
      }).toPass();
    await demo.getByRole('button', { name: 'Highlight comment 2' }).click();
    await expect(item).toContainText('Bananas are on the list.');
    await expect(demo.getByRole('article')).toHaveCount(7);
    await expectInPanel();

    const collapse = demo.getByRole('button', { name: 'Collapse' });
    await collapse.press('Enter');
    await demo.getByRole('button', { name: 'Highlight comment 6' }).press('Enter');
    await expect(item).toBeHidden();
    await demo.getByRole('button', { name: 'Expand' }).press('Enter');
    await expect(item).toContainText('Grapes are on the list.');
    await expectInPanel();
    await expect(collapse).toBeFocused();
  });

  for (const [theme, accent] of [
    ['light', 'rgb(9, 105, 218)'],
    ['dark', 'rgb(31, 111, 235)'],
  ] as const) {
    test(`UIC-COMMENT-THREAD-1.6 marks the selected thread with an accent bar at its start (${theme})`, async ({
      page,
      lab,
    }) => {
      await lab.open('comment-thread', { theme, section: 'States' });
      const place = { width: '3px', left: '3px', top: '10px', bottom: '10px' };
      expect(await page.locator(cell('thread=open mode=interactive')).evaluate(readBar)).toEqual({
        ...place,
        backgroundColor: accent,
      });
      expect(await page.locator(cell('thread=open mode=read-only')).evaluate(readBar)).toEqual({
        ...place,
        backgroundColor: 'rgba(0, 0, 0, 0)',
      });
    });
  }
});
