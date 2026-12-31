import { expect, labTest, matrixCell } from './fixtures.js';

const test = labTest('voice-orb');

test.describe('Voice orb', () => {
  test('UIC-VOICE-ORB-2.1 draws every pattern in every state as a named picture', async ({
    page,
  }) => {
    for (const pattern of ['swirl', 'breathe', 'ripple', 'wave']) {
      for (const state of ['idle', 'listening', 'thinking', 'speaking']) {
        const orb = matrixCell(page, `pattern=${pattern} state=${state}`).getByRole('img', {
          name: `${pattern}, ${state}`,
        });
        await expect(orb).toHaveAttribute('data-pattern', pattern);
        await expect(orb).toHaveAttribute('data-state', state);
        await expect(orb.locator('.ui-voice-orb__body .ui-voice-orb__blob')).toHaveCount(3);
      }
    }
  });

  test('UIC-VOICE-ORB-2.2 sizes the orb, shows rings only for ripple and takes host colors', async ({
    page,
  }) => {
    const sizes = page.locator('[data-lab-demo="sizes"]');
    for (const [name, width] of [
      ['Small', 40],
      ['Medium', 80],
      ['Large', 144],
    ] as const) {
      const box = await sizes.getByRole('img', { name }).boundingBox();
      expect(box?.width).toBe(width);
    }
    const ripple = matrixCell(page, 'pattern=ripple state=speaking').locator('.ui-voice-orb__ring');
    await expect(ripple.first()).toBeVisible();
    await expect(
      matrixCell(page, 'pattern=swirl state=speaking').locator('.ui-voice-orb__ring').first(),
    ).toBeHidden();
    const sunset = page.getByRole('img', { name: 'Sunset colors' }).locator('.ui-voice-orb__body');
    await expect(sunset).toHaveCSS('background-image', /rgb\(236, 72, 153\)/u);
    const custom = page.getByRole('img', { name: 'Your colors' }).locator('.ui-voice-orb__body');
    await expect(custom).toHaveCSS('background-image', /rgb\(6, 182, 212\)/u);
  });

  test('UIC-VOICE-ORB-2.2 keeps every moving part inside the orb', async ({ page }) => {
    const outside = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.ui-voice-orb')].flatMap((orb) => {
          const box = orb.getBoundingClientRect();
          return [...orb.querySelectorAll('*')].flatMap((element) => {
            const part = element.getBoundingClientRect();
            const isOutside =
              part.width > 0 &&
              (part.left < box.left - 1 ||
                part.top < box.top - 1 ||
                part.right > box.right + 1 ||
                part.bottom > box.bottom + 1);
            return isOutside ? [orb.getAttribute('aria-label')] : [];
          });
        }),
      );
    for (let moment = 0; moment < 6; moment += 1) {
      expect(await outside()).toEqual([]);
      // oxlint-disable-next-line playwright/no-wait-for-timeout -- samples the running animations at different moments; no state marks them
      await page.waitForTimeout(250);
    }
  });

  test('UIC-VOICE-ORB-2.2 moves nothing by itself under reduced motion', async ({ page }) => {
    const blob = matrixCell(page, 'pattern=swirl state=speaking')
      .locator('.ui-voice-orb__blob')
      .first();
    await expect(blob).not.toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(blob).toHaveCSS('animation-name', 'none');
  });

  test('UIC-VOICE-ORB-2.2 draws in while the reader speaks and swells while the assistant speaks', async ({
    page,
  }) => {
    // Reduced motion holds every heard level at 0.5, so the sizes settle and can be compared.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const width = async (state: string) => {
      const body = matrixCell(page, `pattern=swirl state=${state}`).locator('.ui-voice-orb__body');
      await expect(body).toHaveCSS('scale', /^0\.\d+$/u);
      const box = await body.boundingBox();
      return box?.width ?? 0;
    };
    const orb = 80;
    await expect.poll(() => width('idle')).toBeCloseTo(orb * 0.88, 0);
    await expect.poll(() => width('thinking')).toBeCloseTo(orb * 0.88, 0);
    await expect.poll(() => width('listening')).toBeCloseTo(orb * 0.83, 0);
    await expect.poll(() => width('speaking')).toBeCloseTo(orb * 0.93, 0);
  });
});
