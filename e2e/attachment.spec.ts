import type { Locator, Page } from '@playwright/test';
import { expect, labTest, matrixCell, test as bareTest } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('attachment');

function cell(page: Page, status: string, removable: string, kind: string) {
  return matrixCell(page, `status=${status} removable=${removable} kind=${kind}`);
}

/** Focuses a control as the keyboard does, so it takes its focus ring. */
async function focusByKeyboard(page: Page, control: Locator) {
  await page.keyboard.press('Shift');
  await control.focus();
  await expect(control).toHaveAttribute('data-focus-visible', 'true');
}

/** The shadow an element, or a pseudo-element of it, is drawn with. */
const ring = (part: Locator, pseudo?: string) =>
  part.evaluate((node, name) => getComputedStyle(node, name).boxShadow, pseudo);

/** The focus halo of the stylesheet as the browser writes it. */
function readFocusHalo(control: Locator) {
  return control.evaluate((node) => {
    const probe = document.createElement('span');
    node.append(probe);
    probe.style.boxShadow = 'var(--ref-focus-halo)';
    const halo = getComputedStyle(probe).boxShadow;
    probe.remove();
    return halo;
  });
}

async function settledViewer(page: Page) {
  const overlay = page.locator('.ui-dialog.ui-media-viewer');
  await expect(overlay).toBeVisible();
  await expect(overlay).not.toHaveAttribute('data-entering');
}

test.describe('Chat Attachment lab', () => {
  test('UIC-ATTACHMENT-1.1 UIC-ATTACHMENT-1.2 UIC-ATTACHMENT-1.3 UIC-ATTACHMENT-1.6 shows every kind as a thumbnail or a chip', async ({
    page,
  }) => {
    const image = cell(page, 'complete', 'no', 'image').locator('.ui-attachment');
    await expect(image).toHaveAttribute('data-display', 'thumbnail');
    const thumbnail = image.getByRole('img', { name: 'Harbour.svg' });
    await expect(thumbnail).toBeVisible();
    await expect(thumbnail).toHaveAttribute('referrerpolicy', 'no-referrer');
    await expect(thumbnail).toHaveAttribute('loading', 'lazy');
    for (const kind of ['pdf', 'archive', 'text', 'file']) {
      const chip = cell(page, 'complete', 'no', kind).locator('.ui-attachment');
      await expect(chip).toHaveAttribute('data-kind', kind);
      await expect(chip).toHaveAttribute('data-display', 'chip');
    }
    const pdf = cell(page, 'complete', 'no', 'pdf');
    await expect(pdf.locator('.ui-attachment__size')).toHaveText('470.7 KB');
    await expect(pdf.locator('.ui-attachment__icon')).toHaveAttribute('data-glyph', 'file-pdf');
    await expect(pdf.getByRole('link', { name: 'Download Trip itinerary.pdf' })).toHaveAttribute(
      'download',
      'Trip itinerary.pdf',
    );
    await expect(page.locator('[data-lab-demo="no-url"] .ui-attachment__icon')).toHaveAttribute(
      'data-glyph',
      'file-image',
    );
  });

  test('UIC-ATTACHMENT-1.4 UIC-ATTACHMENT-1.5 UIC-ATTACHMENT-1.7 shows progress, errors and the remove button', async ({
    page,
  }) => {
    const uploading = cell(page, 'uploading-75', 'no', 'archive');
    const bar = uploading.getByRole('progressbar', { name: 'Uploading Photos from the coast.zip' });
    await expect(bar).toHaveAttribute('aria-valuenow', '75');
    await expect(bar).toHaveAttribute('aria-valuetext', '75%');
    await expect(uploading.getByRole('link')).toHaveCount(0);
    const unmeasured = cell(page, 'uploading-unknown', 'no', 'text').getByRole('progressbar');
    await expect(unmeasured).not.toHaveAttribute('aria-valuenow');
    const failed = cell(page, 'error', 'yes', 'pdf');
    await expect(failed.getByRole('alert')).toContainText(
      'Trip itinerary.pdf could not be uploaded.',
    );
    await failed.getByRole('button', { name: 'Retry' }).click();
    await expect(page.locator('[data-lab-output="action"]')).toHaveText('retry Trip itinerary.pdf');
    await failed.getByRole('button', { name: 'Remove Trip itinerary.pdf' }).click();
    await expect(page.locator('[data-lab-output="action"]')).toHaveText(
      'remove Trip itinerary.pdf',
    );
    await expect(
      cell(page, 'error', 'no', 'pdf').getByRole('button', { name: /^Remove/ }),
    ).toHaveCount(0);
  });

  for (const stylesheet of ['reference', 'shadcn'] as const) {
    test(`UIC-ATTACHMENT-1.2 shows keyboard focus on an image tile's picture and controls (${stylesheet})`, async ({
      page,
      lab,
    }) => {
      await lab.open('attachment', { stylesheet });
      const tile = page
        .locator('.ui-attachment[data-display="thumbnail"]')
        .filter({ has: page.locator('.ui-attachment__preview') })
        .filter({ has: page.locator('.ui-attachment__download') })
        .filter({ has: page.locator('.ui-attachment__remove') })
        .first();
      const picture = tile.locator('.ui-attachment__preview');
      expect(await ring(picture, '::after')).toBe('none');
      await focusByKeyboard(page, picture);
      expect(await ring(picture, '::after')).toContain('inset');
      for (const name of ['download', 'remove']) {
        const control = tile.locator(`.ui-attachment__${name}`);
        const resting = await ring(control);
        await focusByKeyboard(page, control);
        // The control fades its shadow in.
        await expect(async () => {
          expect(await ring(control)).toBe(await readFocusHalo(control));
        }).toPass();
        expect(await ring(control)).not.toBe(resting);
      }
    });
  }

  test('UIC-ATTACHMENT-2.1 UIC-ATTACHMENT-2.2 opens the media viewer from the gallery and returns focus', async ({
    page,
    lab,
  }) => {
    const gallery = page.locator('[data-lab-demo="gallery"]');
    const list = gallery.getByRole('list', { name: 'Trip photos and plans' });
    await expect(list.getByRole('listitem')).toHaveCount(6);
    await expect(list.getByRole('button', { name: /^View / })).toHaveCount(4);
    const opener = list.getByRole('button', { name: 'View Tower.svg' });
    await opener.click();
    await settledViewer(page);
    const dialog = page.getByRole('dialog', { name: 'Tower.svg' });
    await expect(dialog.locator('.ui-media-viewer__counter')).toHaveText('2 of 4');
    await lab.expectAccessible('.ui-dialog');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog', { name: 'Meadow.svg' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.ui-media-viewer')).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('UIC-ATTACHMENT-1.2 UIC-ATTACHMENT-2.1 lists the thumbnail and views and downloads the original', async ({
    page,
  }) => {
    const list = page
      .locator('[data-lab-demo="thumbnails"]')
      .getByRole('list', { name: 'Thumbnails and originals' });
    const lagoon = list.getByRole('button', { name: 'View Lagoon.svg' });
    await expect(lagoon.locator('img')).toHaveAttribute('src', /Thumbnail/);
    await expect(lagoon.locator('img')).not.toHaveAttribute('src', /Original/);
    await lagoon.click();
    await settledViewer(page);
    const dialog = page.getByRole('dialog', { name: 'Lagoon.svg' });
    await expect(dialog.locator('.ui-media-viewer__image')).toHaveAttribute('src', /Original/);
    await expect(dialog.getByRole('link', { name: 'Download Lagoon.svg' })).toHaveAttribute(
      'href',
      /Original/,
    );
    await page.keyboard.press('ArrowRight');
    const cove = page.getByRole('dialog', { name: 'Cove.svg' });
    await expect(cove.locator('.ui-media-viewer__image')).toHaveAttribute(
      'src',
      /Thumbnail%20only/,
    );
    await expect(cove.getByRole('link', { name: 'Download Cove.svg' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(lagoon).toBeFocused();
  });

  bareTest(
    'UIC-ATTACHMENT-2.2 ends the viewer when its gallery empties and opens nothing once refilled',
    async ({ page, lab }) => {
      await page.clock.install();
      await lab.open('attachment');
      await page.clock.pauseAt(Date.now() + 1000);
      const demo = page.locator('[data-lab-demo="emptying"]');
      await demo.getByRole('button', { name: 'Clear in a moment' }).click();
      await demo.getByRole('button', { name: 'View Harbour.svg' }).click();
      await settledViewer(page);
      await expect(page.getByRole('dialog', { name: 'Harbour.svg' })).toBeVisible();
      await page.clock.runFor(1500);
      // Focus returns on the page's own timers.
      await page.clock.resume();
      await expect(page.locator('.ui-media-viewer')).toHaveCount(0);
      const add = demo.getByRole('button', { name: 'Add a photo' });
      await expect(add).toBeFocused();
      await add.click();
      await expect(demo.getByRole('button', { name: 'View Meadow.svg' })).toBeVisible();
      await expect(page.locator('.ui-media-viewer')).toHaveCount(0);
      await expect(add).toBeFocused();
    },
  );

  test('UIC-ATTACHMENT-2.3 UIC-ATTACHMENT-2.4 keeps the focus in the composer strip as files are removed', async ({
    page,
  }) => {
    const strip = page.locator('[data-lab-demo="composer"]');
    const remove = (name: string) => strip.getByRole('button', { name: `Remove ${name}` });
    await remove('Trip itinerary.pdf').focus();
    await page.keyboard.press('Enter');
    await expect(remove('Photos from the coast.zip')).toBeFocused();
    await remove('Dunes.svg').focus();
    await page.keyboard.press('Enter');
    await expect(remove('Packing list.txt')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(remove('Photos from the coast.zip')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(remove('Harbour.svg')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(strip.getByRole('list', { name: 'Files to send' })).toHaveCount(0);
    await expect(strip.getByRole('textbox', { name: 'Message' })).toBeFocused();
  });

  test('UIC-ATTACHMENT-1.5 UIC-ATTACHMENT-2.3 retries a failed upload from the composer strip', async ({
    page,
  }) => {
    const strip = page.locator('[data-lab-demo="composer"]');
    const archive = strip
      .locator('.ui-attachment')
      .filter({ hasText: 'Photos from the coast.zip' });
    await expect(archive).toHaveAttribute('data-status', 'error');
    await expect(archive.getByRole('alert')).toHaveText(/The connection dropped\./);
    await archive.getByRole('button', { name: 'Retry' }).focus();
    await page.keyboard.press('Enter');
    await expect(
      archive.getByRole('button', { name: 'Remove Photos from the coast.zip' }),
    ).toBeFocused();
    await expect(archive).not.toHaveAttribute('data-status', 'error');
    await expect(archive).toHaveAttribute('data-status', 'complete');
    await expect(
      archive.getByRole('link', { name: 'Download Photos from the coast.zip' }),
    ).toBeVisible();
  });

  test('UIC-ATTACHMENT-1.2 asks the owner for a preview from a standalone thumbnail', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="standalone"]');
    await demo.getByRole('button', { name: 'View Harbour.svg' }).click();
    await expect(demo.locator('[data-lab-output="previews"]')).toHaveText('1');
  });

  test('UIC-ATTACHMENT-1.10 shows each image preview in its own shape, cropping only extreme ones', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="shapes"]');
    // Width over height of each previewed image, within a pixel of rounding.
    const expected: [string, number][] = [
      ['Harbour.svg', 1600 / 900],
      ['Tower.svg', 700 / 1200],
      ['Meadow.svg', 1],
      ['Ridge panorama.svg', 3],
      ['Long page.svg', 0.5],
    ];
    for (const [name, ratio] of expected) {
      const preview = demo
        .getByRole('list', { name, exact: true })
        .getByRole('button', { name: `View ${name}` });
      // Thumbnails load lazily, so each is brought into view; its shape follows the load.
      await preview.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => {
          const box = await preview.boundingBox();
          return box ? Math.abs(box.width - box.height * ratio) : Infinity;
        }, name)
        .toBeLessThanOrEqual(2);
      const box = await preview.boundingBox();
      expect(box, name).not.toBeNull();
      if (!box) continue;
      expect(box.width, name).toBeLessThanOrEqual(320);
      expect(box.height, name).toBeLessThanOrEqual(240);
      expect(Math.max(box.width, box.height), name).toBeGreaterThan(200);
    }
    const row = demo.getByRole('list', { name: 'Together' });
    await row.scrollIntoViewIfNeeded();
    for (const [name, ratio] of expected) {
      const box = await row.getByRole('button', { name: `View ${name}` }).boundingBox();
      expect(box, name).not.toBeNull();
      if (!box) continue;
      expect(Math.round(box.height), name).toBe(160);
      expect(Math.abs(box.width - 160 * ratio), name).toBeLessThanOrEqual(2);
    }
  });

  test('UIC-ATTACHMENT-1.6 opens a file on another origin in a new tab and keeps the application', async ({
    page,
  }) => {
    const downloads = page.locator('[data-lab-demo="downloads"]');
    const labUrl = page.url();
    const remote = downloads.getByRole('link', { name: 'Download Stored report.pdf' });
    await expect(remote).toHaveAttribute('target', '_blank');
    const href = await remote.getAttribute('href');
    expect(new URL(href ?? '').origin).not.toBe(new URL(labUrl).origin);
    const [tab] = await Promise.all([page.context().waitForEvent('page'), remote.click()]);
    // The file opens in a tab of its own; the lab stays where it was.
    await tab.close();
    expect(page.url()).toBe(labUrl);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloads.getByRole('link', { name: 'Download Local report.pdf' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Local report.pdf');
    expect(page.url()).toBe(labUrl);

    await downloads.getByRole('button', { name: 'Download Saved report.pdf' }).click();
    await expect(downloads.locator('[data-lab-output="saves"]')).toHaveText('1');
  });
});

test('UIC-ATTACHMENT-3.1 sets composed media beside or above the content at each size', async ({
  page,
  lab,
}) => {
  const sides = async (name: string) => {
    const attachment = page.getByRole('group', { name });
    const media = await boxOf(attachment.locator('.ui-attachment__media'));
    const content = await boxOf(attachment.locator('.ui-attachment__content'));
    return { media, content };
  };
  const beside = await sides('horizontal md complete attachment');
  expect(beside.media.x + beside.media.width).toBeLessThanOrEqual(beside.content.x);
  const above = await sides('vertical md complete attachment');
  expect(above.media.y + above.media.height).toBeLessThanOrEqual(above.content.y);
  const small = await sides('horizontal xs complete attachment');
  expect(small.media.width).toBeLessThan(beside.media.width);
  const failed = page.getByRole('group', { name: 'horizontal md error attachment' });
  await expect(failed).toHaveAttribute('data-status', 'error');
  await lab.expectAccessible('[data-lab-section="Composed from parts"]');
});

test('UIC-ATTACHMENT-3.2 scrolls a row of composed attachments sideways', async ({ page }) => {
  const row = page.getByRole('list', { name: 'Composed files' });
  await expect(row.getByRole('listitem')).toHaveCount(3);
  expect(await row.evaluate((group) => group.scrollWidth > group.clientWidth)).toBe(true);
  await row.getByRole('button', { name: 'Remove coast-route.pdf' }).click();
  await expect(page.locator('[data-lab-output="Removed"]')).toHaveText('coast-route.pdf');
});
