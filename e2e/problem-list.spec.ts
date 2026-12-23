import { expect, matrixCell, test } from './fixtures.js';

test.describe('Problem List lab', () => {
  test('UIC-PROBLEM-LIST-1.1 UIC-PROBLEM-LIST-2.1 counts problems by severity in every content', async ({
    page,
    lab,
  }) => {
    await lab.open('problem-list');
    const cell = (content: string, target: string) =>
      matrixCell(page, `content=${content} target=${target}`).locator(`.ui-problem-list`);
    await expect(cell('empty', 'plain')).toHaveAttribute('data-empty', 'true');
    await expect(cell('empty', 'plain').getByRole('status')).toHaveText('No problems');
    await expect(cell('mixed', 'plain').getByRole('status')).toHaveText('3 errors, 1 warning');
    await expect(cell('warnings', 'jump')).toHaveAttribute('data-severity', 'warning');
    await expect(cell('errors', 'plain').getByRole('button')).toHaveCount(0);
    await expect(cell('errors', 'jump').getByRole('button')).toHaveCount(2);
    await lab.expectAccessible();
  });

  test('UIC-PROBLEM-LIST-1.3 UIC-PROBLEM-LIST-1.4 collects a form fields problems and jumps to them', async ({
    page,
    lab,
  }) => {
    await lab.open('problem-list');
    const form = page.locator('[data-lab-form="booking"]');
    const list = form.locator('.ui-problem-list');
    await expect(list.getByRole('status')).toHaveText('No problems');
    await form.getByRole('button', { name: 'Book' }).click();
    await expect(list.getByRole('status')).toHaveText('2 errors, 1 warning');
    await expect(list.locator('.ui-problem-list__item')).toHaveText([
      'Error: Name A value is required.',
      'Warning: Email Check the address; it has no @.',
      'Error: Seats A value is required.',
    ]);
    await list.getByRole('button', { name: /Seats/ }).click();
    await expect(form.getByRole('textbox', { name: 'Seats' })).toBeFocused();
    await page.keyboard.type('3');
    await form.getByRole('textbox', { name: 'Name' }).fill('Ana');
    await form.getByRole('textbox', { name: 'Email' }).fill('ana@example.com');
    await expect(list.getByRole('status')).toHaveText('No problems');
    await form.getByRole('button', { name: 'Book' }).click();
    await expect(page.locator('[data-lab-output="booked"]')).toHaveText('Ana × 3');
    await lab.expectAccessible();
  });

  test('UIC-PROBLEM-LIST-1.3 moves focus to a document section and reports the problem', async ({
    page,
    lab,
  }) => {
    await lab.open('problem-list');
    const checks = page.locator('[data-lab-document="checks"]');
    await checks.getByRole('button', { name: /Risks/ }).click();
    await expect(checks.getByRole('heading', { name: 'Risks' })).toBeFocused();
    await expect(page.locator('[data-lab-output="picked"]')).toHaveText('risks');
  });

  test('UIC-PROBLEM-LIST-1.5 draws the problems near the view of a long list', async ({
    page,
    lab,
  }) => {
    await lab.open('problem-list');
    const box = page.locator('[data-lab-demo="long"]');
    await box.scrollIntoViewIfNeeded();
    await expect(box.getByRole('status')).toHaveText('2,250 errors, 750 warnings');
    const rows = box.locator('.ui-problem-list__item');
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeLessThan(200);
    await box.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    const last = box.getByRole('button', { name: /Row 3000:/ });
    await expect(last).toHaveCount(1);
    // The stand-ins are about as tall as their rows, so the end stays the end once it is drawn.
    await box.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await expect(last).toBeInViewport();
    expect(await rows.count()).toBeLessThan(300);
    const { row, line } = await box.evaluate((element) => {
      const drawn = element.querySelectorAll('.ui-problem-list__item');
      const [first, second] = [drawn[0], drawn[1]];
      const text = element.querySelector('.ui-problem-list__window');
      if (!first || !second || !text) throw new Error('The list drew no chunk.');
      return {
        row: second.getBoundingClientRect().top - first.getBoundingClientRect().top,
        line: text.getBoundingClientRect().height / 50,
      };
    });
    expect(Math.abs(row - line)).toBeLessThanOrEqual(1.5);
    await lab.expectAccessible();
  });
});
