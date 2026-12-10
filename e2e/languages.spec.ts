import { expect, matrixCell, test } from './fixtures.js';

test.describe('Languages lab', () => {
  test('UIC-PROVIDER-3.3 UIC-PROVIDER-3.5 switches every component to the chosen language without a reload', async ({
    page,
    lab,
  }) => {
    await lab.open('languages');
    const demo = page.locator('[data-lab-demo="switching"]');
    const output = demo.locator('[data-lab-output="page"]');
    await expect(output).toHaveAttribute('lang', 'en-US');
    await expect(output.getByRole('navigation', { name: 'Pagination' })).toBeVisible();
    await expect(output.locator('.ui-load-more')).toHaveText('Load more (1,200 remaining)');
    await expect(output.getByRole('button', { name: 'Retry' })).toBeVisible();
    await expect(demo.locator('[data-lab-output="host"]')).toHaveText(
      '3 guests at the table: Ana, Ben, and Chloé',
    );

    await demo.locator('[data-lab-field="language"]').getByRole('button').first().click();
    await page.getByRole('option', { name: 'Français' }).click();
    await expect(output).toHaveAttribute('lang', 'fr-FR');
    await expect(output.locator('.ui-load-more')).toHaveText(/^Charger plus \(1\s200 restants\)$/);
    await expect(output.getByRole('button', { name: 'Réessayer' })).toBeVisible();
    await expect(output.getByRole('group', { name: 'Réactions' })).toBeVisible();
    await expect(demo.locator('[data-lab-output="host"]')).toHaveText(
      /^3 invités à table\s: Ana, Ben et Chloé$/,
    );

    await demo.locator('[data-lab-field="language"]').getByRole('button').first().click();
    await page.getByRole('option', { name: '日本語' }).click();
    await expect(output).toHaveAttribute('lang', 'ja-JP');
    await expect(output.getByRole('navigation', { name: 'ページ送り' })).toBeVisible();
    await expect(output.getByRole('button', { name: '再試行' })).toBeVisible();
    await expect(demo.locator('[data-lab-output="host"]')).toHaveText(
      'テーブルのゲスト 3 人: Ana、Ben、Chloé',
    );
    await lab.expectAccessible();
  });

  test('UIC-PROVIDER-3.4 counts and lists follow each language', async ({ page, lab }) => {
    await lab.open('languages');
    const cell = (count: string, language: string) =>
      matrixCell(page, `count=${count} language=${language}`);
    await expect(cell('1', 'en')).toHaveText('1 item · Assigned to Ana');
    await expect(cell('2', 'es')).toHaveText('2 elementos · Asignado a Ana y Ben');
    await expect(cell('1200', 'fr')).toHaveText(/^1\s200 éléments · Attribué à Ana, Ben et Chloé$/);
    await expect(cell('3', 'ja')).toHaveText('3 件 · 担当: Ana、Ben、Chloé');
  });
});

test.describe('Languages lab in a French browser', () => {
  test.use({ locale: 'fr-FR' });

  test('UIC-PROVIDER-3.4 UIC-PROVIDER-4.1 formats text without a locale in the browser locale', async ({
    page,
    lab,
  }) => {
    await lab.open('languages');
    await expect(page.locator('[data-lab-output="browser-locale"]')).toHaveText(
      /^1\s200 éléments · Attribué à Ana, Ben et Chloé$/,
    );
  });
});

test.describe('English text in other locales', () => {
  test('UIC-PROVIDER-3.4 picks English plurals and list words whatever the formatting locale', async ({
    page,
    lab,
  }) => {
    await lab.open('languages');
    const shown = (locale: string, count: number) =>
      page.locator(`[data-lab-output="english-${locale}-${count}"]`);
    await expect(shown('ru-RU', 21)).toHaveText('21 items · Assigned to Ana, Ben, and Chloé');
    await expect(shown('ru-RU', 1)).toHaveText(/^1 item · Assigned to Ana$/);
    await expect(shown('ru-RU', 2)).toHaveText(/^2 items · Assigned to Ana and Ben$/);
    await expect(shown('fr-FR', 0)).toHaveText(/^0 items · /);
    await expect(shown('ru-RU', 1200)).toHaveText(/^1\s200 items · /);
  });
});

test('UIC-PROVIDER-3.2 UIC-PROVIDER-3.4 keeps each inherited message in its original language', async ({
  page,
  lab,
}) => {
  await lab.open('languages');
  await expect(page.locator('[data-lab-output="partial-translation"]')).toHaveText(
    /^1\s200 items · Asignado a Ana, Ben y Chloé$/,
  );
  await expect(
    page.getByRole('button', { name: /^Charger plus \(1\s200 restants\)$/ }),
  ).toBeVisible();
});

test('UIC-PROVIDER-3.6 reads the same absent count as empty text and zero matches', async ({
  page,
  lab,
}) => {
  await lab.open('languages');
  await expect(page.getByText('Filter [] · No matches', { exact: true })).toBeVisible();
});
