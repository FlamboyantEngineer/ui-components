import { expect, labTest, matrix, matrixCell } from './fixtures.js';

const test = labTest('chat-sources');
test.describe('Chat Sources lab', () => {
  test('UIC-CHAT-36.1 UIC-CHAT-36.2 lists sources with their details', async ({ page }) => {
    const full = matrixCell(matrix(page, 'chat-sources'), 'count=several details=full');
    const list = full.getByRole('list', { name: 'Sources (3)' });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    const first = list.getByRole('listitem').first();
    await expect(first.getByRole('link', { name: /Lisbon weather by month/ })).toHaveAttribute(
      'target',
      '_blank',
    );
    await expect(first.locator('.ui-chat-sources__site')).toHaveText('example.com');
    await expect(first.locator('.ui-chat-sources__snippet')).toBeVisible();
    const minimal = matrixCell(matrix(page, 'chat-sources'), 'count=one details=minimal');
    await expect(minimal.getByRole('list', { name: 'Sources (1)' })).toBeVisible();
    await expect(minimal.getByRole('link')).toHaveCount(0);
  });
  test('UIC-CHAT-36.1 settles the panel when the page hides it while it slides', async ({
    page,
  }) => {
    const cell = matrixCell(matrix(page, 'chat-sources'), 'count=several details=full');
    const trigger = cell.getByRole('button', { name: 'Sources (3)' });
    const panel = cell.locator('.ui-chat-sources__panel');
    const wasExpanded = (await trigger.getAttribute('aria-expanded')) === 'true';
    for (const isExpanded of [!wasExpanded, wasExpanded]) {
      await trigger.evaluate(async (button: HTMLElement) => {
        const root = document.getElementById('lab-root');
        const slide = button.parentElement?.querySelector('.ui-chat-sources__panel');
        if (!root || !slide) throw new Error('lab not rendered');
        const cancelled = new Promise((resolve) => {
          slide.addEventListener('transitioncancel', resolve, { once: true });
        });
        slide.addEventListener('transitionstart', () => (root.style.display = 'none'), {
          once: true,
        });
        button.click();
        await cancelled;
        root.style.display = '';
      });
      await expect(trigger).toHaveAttribute('aria-expanded', String(isExpanded));
      if (isExpanded) await expect(panel).toHaveCSS('--disclosure-panel-height', 'auto');
      else await expect(panel).toHaveAttribute('hidden', 'until-found');
    }
  });
  test('UIC-CHAT-37.1 UIC-CHAT-37.2 previews a citation by keyboard and closes it with Escape', async ({
    page,
    lab,
  }) => {
    const sentence = matrix(page, 'chat-sources').locator('[data-lab-demo="citations"]');
    const citation = sentence.getByRole('link', { name: /^Source 1: Lisbon weather by month/ });
    await expect(citation.locator('.ui-chat-citation__marker')).toHaveText('[1]');
    await expect(citation).toHaveAttribute('href', 'https://www.example.com/lisbon/weather');
    await expect(citation.locator('.ui-link__external-icon')).toBeHidden();
    await citation.focus();
    const card = page.getByRole('dialog', { name: 'Lisbon weather by month' });
    await expect(card).toBeVisible();
    await expect(card).not.toHaveAttribute('data-entering');
    await expect(citation).toBeFocused();
    await expect(card.locator('.ui-chat-citation__site')).toHaveText('example.com');
    await expect(card.locator('.ui-chat-citation__snippet')).toContainText('Winters are mild');
    await lab.expectAccessible('.ui-chat-citation__card');
    await page.keyboard.press('Tab');
    await expect(card.getByRole('link', { name: /Lisbon weather by month/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await expect(citation).toBeFocused();
  });
  test('UIC-CHAT-37.2 previews a citation when the pointer rests on it', async ({ page }) => {
    const citation = page
      .locator('[data-lab-demo="citations"]')
      .getByRole('link', { name: /^Source 2: Coastal rail timetable/ });
    await citation.scrollIntoViewIfNeeded();
    await page.mouse.move(5, 300);
    await citation.hover();
    await expect(page.getByRole('dialog', { name: 'Coastal rail timetable' })).toBeVisible();
    await expect(citation).toHaveCSS('vertical-align', 'super');
  });
  test('UIC-CHAT-37.3 opens the card of a source without a URL on press', async ({ page }) => {
    const marker = page
      .locator('[data-lab-demo="citations"]')
      .getByRole('button', { name: 'Source 3: Trip notes' });
    await marker.focus();
    await page.keyboard.press('Enter');
    const card = page.getByRole('dialog', { name: 'Trip notes' });
    await expect(card).toBeVisible();
    await expect(card.locator('.ui-chat-citation__title')).toHaveText('Trip notes');
  });
  test('UIC-CHAT-38.1 turns an answer’s markers into citations of its sources', async ({
    page,
  }) => {
    const answer = matrix(page, 'chat-sources').locator('[data-lab-demo="answer"]');
    await expect(answer.locator('.ui-markdown .ui-chat-citation')).toHaveCount(5);
    await expect(answer.locator('.ui-markdown')).toContainText('such as [7], stays text');
    await expect(answer.getByText('list[1]')).toHaveJSProperty('tagName', 'CODE');
    const link = answer.getByRole('link', { name: /^the timetable \[2\]/ });
    await expect(link).toHaveAttribute('href', 'https://example.com/timetable');
    await expect(link.locator('a, button')).toHaveCount(0);
    await expect(answer.locator('label a, label button')).toHaveCount(0);
    await expect(answer.getByRole('checkbox', { name: 'Booked the train [2]' })).toBeChecked();
  });
  test('UIC-CHAT-36.4 keeps an answer’s sources collapsed until the trigger opens them', async ({
    page,
    lab,
  }) => {
    const answer = matrix(page, 'chat-sources').locator('[data-lab-demo="answer"]');
    const trigger = answer.getByRole('button', { name: 'Sources (3)' });
    const list = answer.getByRole('list', { name: 'Sources (3)' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(list).toBeHidden();
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(list).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(answer.locator('.ui-chat-sources')).toHaveAttribute('data-expanded', 'true');
    await lab.expectAccessible('[data-lab-demo="answer"]');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(list).toBeHidden();
    await page.keyboard.press('Space');
    await expect(list).toBeVisible();
  });
});
