import { cellSelector, expect, labTest, test as bareTest } from './fixtures.js';

const test = labTest('inline-edit');

const cell = (id: string) => `${cellSelector(id)} .ui-inline-edit`;
const field = (name: string) => `[data-lab-demo="recipe"] [data-lab-field="${name}"]`;

test.describe('Inline Edit lab', () => {
  test('UIC-INLINE-EDIT-1.1 UIC-INLINE-EDIT-1.2 shows values and opens the editor in place', async ({
    page,
  }) => {
    const value = page.locator(cell('state=value buttons=without'));
    await expect(value.locator('.ui-inline-edit__value')).toHaveText('Seeded rye loaf');
    const empty = page.locator(cell('state=empty buttons=without'));
    await expect(empty).toHaveAttribute('data-empty', 'true');
    await expect(empty.locator('.ui-inline-edit__placeholder')).toHaveText('Add a title');
    await expect(page.locator(cell('state=editing buttons=with'))).toHaveAttribute(
      'data-editing',
      'true',
    );
    await expect(
      page.locator(cell('state=disabled buttons=without')).getByRole('button'),
    ).toBeDisabled();
    await value.getByRole('button').click();
    await expect(value).toHaveAttribute('data-editing', 'true');
    const input = value.getByRole('textbox');
    await expect(input).toBeFocused();
    expect(await input.evaluate((element: HTMLInputElement) => element.selectionEnd)).toBe(15);
    await page.keyboard.press('Escape');
    await expect(value.getByRole('button')).toBeFocused();
    await page.keyboard.press('F2');
    await expect(input).toBeFocused();
  });

  test('UIC-INLINE-EDIT-1.3 UIC-INLINE-EDIT-1.4 UIC-INLINE-EDIT-1.6 saves after a pending save', async ({
    page,
  }) => {
    const title = page.locator(field('title'));
    await title.getByRole('button', { name: /^Edit Title/ }).click();
    await page.keyboard.type('Wholegrain loaf');
    await page.keyboard.press('Enter');
    await expect(title).toHaveAttribute('data-pending', 'true');
    await expect(title.getByRole('button', { name: /^Edit Title/ })).toBeFocused();
    await expect(title.locator('.ui-inline-edit__value')).toHaveText('Wholegrain loaf');
    await expect(title).not.toHaveAttribute('data-pending');
    const servings = page.locator(field('servings'));
    await servings.getByRole('button', { name: /^Edit Servings/ }).click();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await expect(servings.locator('.ui-inline-edit__value')).toHaveText('9 servings');
    // Typed text reaches the save: the number field parses it on Enter or on leaving first.
    await servings.getByRole('button', { name: /^Edit Servings/ }).click();
    await page.keyboard.type('12');
    await page.keyboard.press('Enter');
    await expect(servings.locator('.ui-inline-edit__value')).toHaveText('12 servings');
    await servings.getByRole('button', { name: /^Edit Servings/ }).click();
    await page.keyboard.type('1,500');
    await page.keyboard.press('Tab');
    await expect(servings.locator('.ui-inline-edit__value')).toHaveText('1500 servings');
  });

  test('UIC-INLINE-EDIT-1.6 keeps the editor open with a failed save', async ({ page }) => {
    const title = page.locator(field('title'));
    await title.getByRole('button', { name: /^Edit Title/ }).click();
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    const error = title.getByRole('alert');
    await expect(error).toHaveText('A title is required.');
    await expect(title).toHaveAttribute('data-invalid', 'true');
    await expect(title.getByRole('textbox', { name: 'Title' })).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(title.locator('.ui-inline-edit__value')).toHaveText('Seeded rye loaf');
    await expect(title).not.toHaveAttribute('data-invalid');
  });

  test('UIC-INLINE-EDIT-1.4 UIC-INLINE-EDIT-1.5 saves on leaving and a select saves its choice', async ({
    page,
  }) => {
    const notes = page.locator(field('notes'));
    await notes.getByRole('button', { name: /^Edit Notes/ }).click();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Bake hot.');
    await expect(notes).toHaveAttribute('data-editing', 'true');
    await page.locator('[data-lab-demo="recipe"] dt').first().click();
    await expect(notes.locator('.ui-inline-edit__value')).toHaveText(
      'Rest the dough overnight.\nBake hot.',
    );
    const cuisine = page.locator(field('cuisine'));
    await cuisine.getByRole('button', { name: /^Edit Cuisine/ }).click();
    await page.keyboard.press('Enter');
    await page.getByRole('option', { name: 'Japanese' }).click();
    await expect(cuisine.locator('.ui-inline-edit__value')).toHaveText('Japanese');
  });

  test('UIC-INLINE-EDIT-1.6 saves a cleared choice queued behind a pending choice', async ({
    page,
  }) => {
    const cuisine = page.locator(field('cuisine'));
    await cuisine.getByRole('button', { name: /^Edit Cuisine/ }).click();
    await page.keyboard.press('Enter');
    await page.getByRole('option', { name: 'Italian' }).click();
    await expect(cuisine).toHaveAttribute('data-pending');
    await cuisine.getByRole('button', { name: 'Clear cuisine' }).click();
    await expect(cuisine.locator('.ui-inline-edit__placeholder')).toHaveText('No cuisine');
    await expect(cuisine).not.toHaveAttribute('data-pending');
  });

  test('UIC-INLINE-EDIT-1.7 saves a date with the save button', async ({ page }) => {
    const bakeOn = page.locator(field('bake-on'));
    await bakeOn.getByRole('button', { name: /^Edit Bake on/ }).click();
    const save = bakeOn.getByRole('button', { name: 'Save' });
    await expect(bakeOn.locator('.ui-inline-edit__cancel')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await save.click();
    await expect(bakeOn.locator('.ui-inline-edit__value')).toHaveText('Jun 2, 2026');
  });

  bareTest('UIC-INLINE-EDIT-1.8 freezes an open editor while locked', async ({ page, lab }) => {
    await page.clock.install();
    await lab.open('inline-edit');
    await page.clock.pauseAt(Date.now() + 1000);
    const lockable = page.locator('[data-lab-field="lockable"]');
    await lockable.getByRole('button', { name: 'Lock in 1.5 seconds' }).click();
    await lockable.getByRole('button', { name: /^Edit Note/ }).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Bake at dawn');
    const note = lockable.getByRole('textbox', { name: 'Note' });
    await expect(note).toHaveValue('Bake at dawn');
    await page.clock.runFor(1500);
    await page.clock.resume();
    await expect(note).toBeDisabled();
    await expect(note).toHaveValue('Bake at dawn');
    await expect(lockable.getByRole('button', { name: 'Save' })).toBeDisabled();
    await lockable.getByRole('button', { name: 'Unlock' }).click();
    await note.click();
    await page.keyboard.press('Enter');
    await expect(lockable.locator('.ui-inline-edit__value')).toHaveText('Bake at dawn');
  });

  test('UIC-INLINE-EDIT-1.2 focuses the first part Tab reaches when opening', async ({ page }) => {
    const baker = page.locator('[data-lab-field="baker"]');
    await baker.getByRole('button', { name: /^Edit Baker/ }).click();
    const input = baker.getByRole('textbox', { name: 'Baker' });
    await expect(input).toBeFocused();
    expect(
      await input.evaluate((element: HTMLInputElement) => [
        element.selectionStart,
        element.selectionEnd,
      ]),
    ).toEqual([0, 12]);
    await page.keyboard.type('Ana Lima');
    await page.keyboard.press('Enter');
    await expect(baker.locator('.ui-inline-edit__value')).toHaveText('Ana Lima');
  });

  test('UIC-INLINE-EDIT-2.1 names the read view and passes axe', async ({ page, lab }) => {
    await expect(
      page.locator(field('title')).getByRole('button', { name: 'Edit Title Seeded rye loaf' }),
    ).toBeVisible();
    await page.locator(cell('state=value buttons=with')).getByRole('button').click();
    await lab.expectAccessible(
      `[data-lab-section="A recipe's details"], [data-lab-section="States"]`,
    );
  });

  test('UIC-INLINE-EDIT-1.6 keeps and saves text typed while a save runs', async ({ page }) => {
    const title = page.locator(field('title'));
    await title.getByRole('button').click();
    const input = title.getByRole('textbox');
    await input.fill('Spelt');
    await input.press('Enter');
    await expect(title).toHaveAttribute('data-pending', 'true');
    await input.press('End');
    await page.keyboard.type(' loaf');
    await page.keyboard.press('Enter');
    await expect(title).not.toHaveAttribute('data-editing');
    await expect(title.locator('.ui-inline-edit__value')).toHaveText('Spelt loaf');
  });
});

test('UIC-INLINE-EDIT-1.2 keeps the focus frame the same size from editing to the read view after Enter', async ({
  page,
}) => {
  const title = page.locator(field('title'));
  const read = title.locator('.ui-inline-edit__read');
  const frame = (locator: typeof read) =>
    locator.evaluate((node) => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return {
        x: Math.round(box.x),
        y: Math.round(box.y),
        height: Math.round(box.height),
        border: style.borderTopWidth,
        borderColor: style.borderTopColor,
        outline: `${style.outlineStyle} ${style.outlineWidth}`,
        shadow: style.boxShadow,
      };
    });
  await read.focus();
  await page.keyboard.press('Enter');
  const input = title.getByRole('textbox');
  await expect(input).toBeFocused();
  const editing = await frame(input);
  await page.keyboard.press('End');
  await page.keyboard.type(' again');
  await page.keyboard.press('Enter');
  await expect(read).toBeFocused();
  await expect(read).toHaveAttribute('data-focus-visible', 'true');
  const after = await frame(read);
  expect(after).toEqual({ ...editing, shadow: 'none' });
  expect(editing.shadow).toBe('none');
});

test('UIC-INLINE-EDIT-1.1 hovers with a light fill and a small pencil', async ({ page }) => {
  const read = page.locator(field('title')).locator('.ui-inline-edit__read');
  await read.hover();
  const icon = read.locator('.ui-inline-edit__icon');
  await expect(icon).toHaveCSS('opacity', '1');
  const size = await icon.boundingBox();
  expect(size?.width).toBe(12);
  const fill = await read.evaluate((node) => getComputedStyle(node).backgroundColor);
  const alpha = Number(/[\d.]+(?=\))/.exec(fill)?.[0]);
  expect(alpha).toBeGreaterThan(0);
  expect(alpha).toBeLessThan(0.05);
  await expect(read).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
});

test.describe('Inline Edit host cases', () => {
  test('UIC-INLINE-EDIT-1.2 UIC-INLINE-EDIT-1.5 follows a page that opens and closes the editor', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="owned-editing"]');
    const log = demo.locator('[data-lab-output="editing-log"]');
    await demo.getByRole('button', { name: 'Edit from the page' }).click();
    const box = demo.getByRole('textbox', { name: 'Loaf' });
    await expect(box).toBeVisible();
    await expect(demo.locator('[data-lab-output="editing"]')).toHaveText('open');
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);
    await expect(log).toHaveText('close');
    await demo.getByRole('button', { name: /^Edit Loaf/ }).click();
    await expect(log).toHaveText('close, open');
    await demo.getByRole('button', { name: 'Close from the page' }).click();
    await expect(box).toHaveCount(0);
    await expect(demo.locator('[data-lab-output="editing"]')).toHaveText('closed');
  });

  test('UIC-INLINE-EDIT-1.6 a custom editor shows isPending while its save runs', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="pending-editor"]');
    await demo.getByRole('button', { name: /^Edit Step/ }).click();
    const box = demo.getByRole('textbox', { name: 'Step' });
    await box.fill('Proof overnight');
    const state = demo.locator('[data-lab-output="editor-state"]');
    await expect(state).toHaveText('Press Enter to save');
    await box.press('Enter');
    await expect(state).toHaveText('Saving…');
    await expect(box).toHaveAttribute('readonly', '');
    await expect(box).toBeEnabled();
    await expect(box).toHaveCount(0, { timeout: 5000 });
    await expect(demo.locator('.ui-inline-edit__value')).toHaveText('Proof overnight');
    await lab.expectAccessible('[data-lab-demo="pending-editor"]');
  });

  test('UIC-INLINE-EDIT-1.8 draws a disabled value muted', async ({ page }) => {
    const read = (state: string) =>
      page.locator(cell(`state=${state} buttons=without`)).getByRole('button');
    await expect(read('value')).toHaveCSS('color', 'rgb(31, 35, 40)');
    await expect(read('disabled')).toHaveCSS('color', 'rgb(89, 99, 110)');
    await expect(read('value').locator('.ui-inline-edit__icon')).toHaveCSS('opacity', '0');
  });

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true, isMobile: true });

    test('UIC-INLINE-EDIT-1.1 shows the edit glyph at rest', async ({ page }) => {
      const icon = page
        .locator(cell('state=value buttons=without'))
        .locator('.ui-inline-edit__icon');
      await expect(icon).toHaveCSS('opacity', '0.6');
    });
  });
});
