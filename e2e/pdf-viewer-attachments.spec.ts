import type { Page } from '@playwright/test';
import { expect, type LabFixture, test } from './fixtures.js';

/** Opens the lab on the attached files case and waits until its page shows its text. */
async function openAttachedFiles(page: Page, lab: LabFixture) {
  await lab.open('pdf-viewer', { section: ['Attached files'] });
  const root = page.locator('[data-lab-case="attachments"]');
  await expect(
    root.locator('.ui-pdf-viewer__text-layer [role="presentation"]').first(),
  ).toBeVisible({ timeout: 30_000 });
  return root;
}

test.describe('PDF Viewer attached files', () => {
  test('UIC-PDF-VIEWER-12.1 UIC-PDF-VIEWER-12.2 lists the catalog and pinned files in the Attachments tab', async ({
    page,
    lab,
  }) => {
    const root = await openAttachedFiles(page, lab);
    await root.getByRole('tab', { name: 'Attachments' }).click();
    const list = root.getByRole('list', { name: 'Attachments' });
    await expect(list.getByRole('listitem')).toHaveCount(6);
    await expect(list.getByRole('button', { name: /^bracket\.step/ })).toContainText(
      'Bracket, STEP AP214',
    );
    // Save stays beside the file's name in the narrow sidebar.
    const row = list.getByRole('listitem').first();
    const name = await row.getByRole('button', { name: /^bracket\.step/ }).boundingBox();
    const save = await row.getByRole('button', { name: 'Download bracket.step' }).boundingBox();
    expect(save?.y).toBeLessThan((name?.y ?? 0) + (name?.height ?? 0));
  });

  test('UIC-PDF-VIEWER-12.4 opens a nested PDF and a picture in place and goes back', async ({
    page,
    lab,
  }) => {
    const root = await openAttachedFiles(page, lab);
    await root.getByRole('tab', { name: 'Attachments' }).click();
    const list = root.getByRole('list', { name: 'Attachments' });
    const datasheet = list.getByRole('button', { name: /^datasheet\.pdf/ });
    await datasheet.click();

    const view = root.getByRole('region', { name: 'datasheet.pdf' });
    const nested = view.getByRole('document', { name: 'datasheet.pdf' });
    await expect(nested.getByText('Long Report, page 1')).toBeVisible();
    await expect(root.getByRole('document', { name: 'Parts sheet' })).toBeHidden();
    const back = view.getByRole('button', { name: 'Back to Parts sheet' });
    await expect(back).toBeFocused();
    await back.press('Enter');
    await expect(view).toHaveCount(0);
    await expect(datasheet).toBeFocused();
    await expect(root.getByRole('document', { name: 'Parts sheet' })).toBeVisible();

    await list.getByRole('button', { name: /^drawing\.png/ }).click();
    const picture = root.getByRole('region', { name: 'drawing.png' }).getByRole('img');
    await expect(picture).toBeVisible();
    await expect(picture).toHaveJSProperty('naturalWidth', 160);
  });

  test('UIC-PDF-VIEWER-12.3 opens a pinned model in the host viewer from its pin', async ({
    page,
    lab,
  }) => {
    const root = await openAttachedFiles(page, lab);
    const pin = root.getByRole('button', { name: 'Open attachment fixture.stl' });
    // The pin sits over the paperclip the page draws, at its spot on the page.
    const pageBox = await root.locator('.ui-pdf-viewer__page').first().boundingBox();
    const pinBox = await pin.boundingBox();
    const scale = (pageBox?.width ?? 0) / 420;
    expect(Math.abs((pinBox?.x ?? 0) - (pageBox?.x ?? 0) - 340 * scale)).toBeLessThan(1.5);
    expect(Math.abs((pinBox?.y ?? 0) - (pageBox?.y ?? 0) - (595 - 494) * scale)).toBeLessThan(1.5);
    await pin.click();
    const view = root.getByRole('region', { name: 'fixture.stl' });
    await expect(view.getByRole('img', { name: 'fixture.stl, 24 triangles' })).toBeVisible();
    await view.getByRole('button', { name: 'Back to Parts sheet' }).click();
    await expect(pin).toBeFocused();
  });
});
