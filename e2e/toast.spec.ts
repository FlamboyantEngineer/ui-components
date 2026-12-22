import { expect, matrixCell, test } from './fixtures.js';

test.describe('Toast lab', () => {
  test('UIC-TOAST-2.3 UIC-TOAST-3.1 draws every tone and content in place', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const cells = page.locator('table[data-lab-matrix="tone content"] td[data-lab-cell]');
    expect(await cells.count()).toBe(4 * 4);
    const glyphs = { info: 'info', success: 'success', warning: 'warning', danger: 'error' };
    for (const [tone, glyph] of Object.entries(glyphs)) {
      const toast = matrixCell(page, `tone=${tone} content=description`).locator(`.ui-toast`);
      await expect(toast).toHaveAttribute('data-tone', tone);
      await expect(toast.locator('.ui-toast__icon')).toHaveAttribute('data-glyph', glyph);
    }
    await expect(page.locator('.ui-toast-region')).toHaveCount(0);
    await lab.expectAccessible();
  });

  test('UIC-TOAST-3.1 centres the glyph, action and close button on the content', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const toast = matrixCell(page, 'tone=warning content=action').locator('.ui-toast');
    // Measure every part in one frame, after the enter animation, so the toast cannot move between reads.
    await expect(toast).not.toHaveAttribute('data-entering');
    const offsets = await toast.evaluate((node) => {
      const middle = (selector: string) => {
        const part = node.querySelector(selector);
        if (!part) throw new Error(`The toast has no ${selector}.`);
        const box = part.getBoundingClientRect();
        return box.top + box.height / 2;
      };
      const content = middle('.ui-toast__content');
      return ['.ui-toast__icon', '.ui-toast__action', '.ui-toast__close'].map((part) =>
        Math.abs(middle(part) - content),
      );
    });
    for (const offset of offsets) expect(offset).toBeLessThan(2);
  });

  test('UIC-TOAST-2.3 shows every toast of a list in place, reachable and uncovered', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const demo = page.locator('[data-lab-demo="in-place-list"]');
    const toasts = demo.locator('.ui-toast');
    await expect(toasts).toHaveCount(4);
    const boxes = [];
    for (const toast of await toasts.all()) {
      await expect(toast).toHaveCSS('opacity', '1');
      const box = await toast.boundingBox();
      expect(box?.width).toBeLessThanOrEqual(280);
      boxes.push(box);
    }
    // Newest first, each below the one before it, so no toast covers another.
    for (const [index, box] of boxes.entries()) {
      if (index > 0) expect(box?.y).toBeGreaterThanOrEqual((boxes[index - 1]?.y ?? 0) + 1);
    }
    const dismissButtons = demo.getByRole('button', { name: 'Dismiss' });
    await expect(dismissButtons).toHaveCount(4);
    await dismissButtons.first().focus();
    for (const index of [1, 2, 3]) {
      // Tab passes the toast itself and, on the last one, its action.
      await expect(async () => {
        await page.keyboard.press('Tab');
        await expect(dismissButtons.nth(index)).toBeFocused({ timeout: 200 });
      }).toPass();
      const button = dismissButtons.nth(index);
      const covered = await button.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return !element.contains(hit);
      });
      expect(covered).toBe(false);
    }
    await demo.getByRole('button', { name: 'Retry' }).press('Enter');
    await expect(toasts).toHaveCount(3);
    await dismissButtons.first().press('Enter');
    await expect(toasts).toHaveCount(2);
    await lab.expectAccessible('[data-lab-demo="in-place-list"]');
  });

  test('UIC-TOAST-1.1 UIC-TOAST-2.1 UIC-TOAST-2.2 pushes toasts into a landmark without moving focus', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const pushInfo = page.locator('[data-lab-push="info"]');
    await pushInfo.focus();
    await page.keyboard.press('Enter');
    const region = page.locator('.ui-toast-region');
    await expect(page.getByRole('region', { name: /^1 notification/ })).toBeVisible();
    await expect(pushInfo).toBeFocused();
    const viewport = page.viewportSize();
    const box = await region.boundingBox();
    expect(Math.round((box?.x ?? 0) + (box?.width ?? 0))).toBe((viewport?.width ?? 0) - 16);
    await page.locator('[data-lab-push="danger"]').click();
    await expect(page.getByRole('region', { name: /^2 notifications/ })).toBeVisible();
    const titles = region.locator('.ui-toast__title');
    await expect(titles).toHaveText(['Upload failed', 'Draft saved']);
    await expect(
      region.getByRole('alertdialog', { name: 'Upload failed' }).locator('.ui-toast__content'),
    ).toHaveAttribute('role', 'alert');
    await expect(
      region.getByRole('alertdialog', { name: 'Draft saved' }).locator('.ui-toast__content'),
    ).toHaveAttribute('role', 'status');
    await lab.expectAccessible('.ui-toast-region');
  });

  test('UIC-TOAST-2.2 announces a polite toast through a live region already on the page', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    // Every polite live region on the page before any toast arrives is marked.
    const polite = page.locator('.ui-announcer__polite');
    await expect(polite).not.toHaveCount(0);
    await polite.evaluateAll((nodes) => {
      for (const node of nodes) node.setAttribute('data-lab-mark', 'before');
    });
    await page.locator('[data-lab-push="info"]').click();
    // The toast's text arrives in one of them, so the change is announced.
    const announced = polite.filter({ hasText: 'Draft saved' });
    await expect(announced).toHaveCount(1);
    await expect(announced).toHaveAttribute('data-lab-mark', 'before');
  });

  test('UIC-TOAST-3.3 UIC-TOAST-3.4 runs the action or dismisses', async ({ page, lab }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="action"]').click();
    const region = page.locator('.ui-toast-region');
    await region.getByRole('button', { name: 'Undo' }).click();
    await expect(region.getByRole('alertdialog')).toHaveCount(0);
    await page.locator('[data-lab-push="replace"]').click();
    await page.locator('[data-lab-push="replace"]').click();
    await expect(region.locator('.ui-toast__title')).toHaveText(['Uploading 2 of 3']);
    await region.getByRole('button', { name: 'Dismiss' }).click();
    await expect(region.getByRole('alertdialog')).toHaveCount(0);
  });

  test('UIC-TOAST-1.4 adds a toast from the onClose of a dismissed one', async ({ page, lab }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="follow-up"]').click();
    const region = page.locator('.ui-toast-region');
    await expect(region.locator('.ui-toast__title')).toHaveText(['Import finished']);
    await region.getByRole('button', { name: 'Dismiss' }).click();
    await expect(region.locator('.ui-toast__title')).toHaveText(['Review the imported rows']);
    await region.getByRole('button', { name: 'Dismiss' }).click();
    await expect(region.getByRole('alertdialog')).toHaveCount(0);
  });

  test('UIC-TOAST-1.2 closes short-lived toasts unless the region is hovered', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="short"]').click();
    const toast = page.getByRole('alertdialog', { name: 'Copied' });
    await expect(toast).toBeVisible();
    await expect(toast).toHaveCount(0, { timeout: 5000 });

    await page.locator('[data-lab-push="short"]').click();
    await page.getByRole('alertdialog', { name: 'Copied' }).hover();
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- outlasts the short timeout while hovered, which pauses it
    await page.waitForTimeout(2500);
    await expect(page.getByRole('alertdialog', { name: 'Copied' })).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(page.getByRole('alertdialog', { name: 'Copied' })).toHaveCount(0, {
      timeout: 5000,
    });
  });

  test('UIC-TOAST-1.2 runs a covered or hidden toast on with the time that remained', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const demo = page.locator('[data-lab-demo="shown-again"]');
    const timed = demo.getByRole('alertdialog', { name: 'Export ready' });
    await demo.locator('[data-lab-push="timed"]').click();
    await expect(timed).toBeVisible();
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- lets two of the four seconds pass before the toast is covered
    await page.waitForTimeout(2000);
    await demo.locator('[data-lab-push="cover"]').click();
    await expect(timed).toHaveCount(0);
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- outlasts the remaining time while covered, which pauses it
    await page.waitForTimeout(3000);
    await demo.locator('[data-lab-action="uncover"]').click();
    await expect(timed).toBeVisible();
    // About two seconds remained; starting over would keep it for four.
    await expect(timed).toHaveCount(0, { timeout: 3200 });

    await demo.locator('[data-lab-push="timed"]').click();
    await expect(timed).toBeVisible();
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- lets two of the four seconds pass before the list is hidden
    await page.waitForTimeout(2000);
    await demo.locator('[data-lab-action="toggle-list"]').click();
    await expect(timed).toHaveCount(0);
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- outlasts the remaining time while hidden, which pauses it
    await page.waitForTimeout(3000);
    await demo.locator('[data-lab-action="toggle-list"]').click();
    await expect(timed).toBeVisible();
    await expect(timed).toHaveCount(0, { timeout: 3200 });
  });

  test('UIC-TOAST-4.1 closes a toast whose action leaves the page that shows it', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    const demo = page.locator('[data-lab-demo="leaving-page"]');
    await demo.locator('[data-lab-push="leaving"]').click();
    await demo.getByRole('button', { name: 'Open trash' }).click();
    await expect(demo.getByText('Trash opened.')).toBeVisible();
    await expect(demo.locator('[data-lab-output="closed"]')).toHaveText('Toasts closed: 1');
    await demo.locator('[data-lab-push="leaving"]').click();
    await expect(demo.getByRole('alertdialog', { name: 'Row deleted' })).toHaveCount(1);
    await demo.getByRole('button', { name: 'Open trash' }).click();
    await expect(demo.locator('[data-lab-output="closed"]')).toHaveText('Toasts closed: 2');
  });

  test('UIC-TOAST-1.5 UIC-TOAST-3.6 updates a pending toast in place', async ({ page, lab }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="pending"]').click();
    const toast = page.locator('.ui-toast-region .ui-toast');
    await expect(toast).toHaveAttribute('data-pending', 'true');
    await expect(toast.locator('.ui-toast__spinner')).toBeVisible();
    await expect(toast.locator('.ui-toast__icon')).toHaveCount(0);
    await toast.evaluate((node) => node.setAttribute('data-lab-mark', 'same'));
    await page.locator('[data-lab-action="advance"]').click();
    await expect(toast.locator('.ui-toast__title')).toHaveText('Uploading 2 of 3');
    await expect(toast).toHaveAttribute('data-lab-mark', 'same');
    await page.locator('[data-lab-action="advance"]').click();
    await expect(toast).toHaveAttribute('data-tone', 'success');
    await expect(toast).not.toHaveAttribute('data-pending');
    await expect(toast.getByRole('status')).toHaveText('Three files uploaded');
    await expect(toast).toHaveAttribute('data-lab-mark', 'same');
    await lab.expectAccessible('.ui-toast-region');
  });

  test('UIC-TOAST-1.6 settles a promise toast into success or error', async ({ page, lab }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="promise"]').click();
    const saving = page.getByRole('alertdialog', { name: 'Saving recipes' });
    await expect(saving).toHaveAttribute('data-pending', 'true');
    await page.locator('[data-lab-action="resolve"]').click();
    const saved = page.getByRole('alertdialog', { name: '12 recipes saved' });
    await expect(saved).toHaveAttribute('data-tone', 'success');
    await expect(saved).not.toHaveAttribute('data-pending');
    await page.locator('[data-lab-push="promise"]').click();
    await page.locator('[data-lab-action="reject"]').click();
    const failed = page.getByRole('alertdialog', { name: 'Recipes not saved' });
    await expect(failed).toHaveAttribute('data-tone', 'danger');
    await expect(failed.getByRole('alert')).toContainText('Check your connection.');
  });

  test('UIC-TOAST-4.1 UIC-ENTER-EXIT-1.3 plays the enter and exit of a toast', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    // Slow the reference motion so each phase holds until the test finishes it.
    await page.addStyleTag({
      content:
        '.ui-toast { animation-duration: 60s !important; transition-duration: 60s !important; }',
    });
    const finish = (selector: string) =>
      page.locator(selector).evaluate((node) => {
        const running = node.getAnimations();
        for (const animation of running) animation.finish();
        return running.length;
      });
    await page.locator('[data-lab-push="action"]').click();
    const toast = page.getByRole('alertdialog', { name: 'Row deleted' });
    await expect(toast).toHaveAttribute('data-entering', 'true');
    expect(await finish('.ui-toast-region .ui-toast')).toBeGreaterThan(0);
    await expect(toast).not.toHaveAttribute('data-entering');
    await toast.getByRole('button', { name: 'Dismiss' }).click();
    await expect(toast).toHaveAttribute('data-exiting', 'true');
    await expect(toast).toBeVisible();
    expect(await finish('.ui-toast-region .ui-toast')).toBeGreaterThan(0);
    await expect(toast).toHaveCount(0);
    await expect(page.locator('.ui-toast-region')).toHaveCount(0);
  });

  test('UIC-TOAST-4.2 swipes a toast away to the right', async ({ page, lab }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="action"]').click();
    const toast = page.getByRole('alertdialog', { name: 'Row deleted' });
    await expect(toast).toHaveAttribute('data-swipe-direction', 'right');
    const title = await toast.locator('.ui-toast__title').boundingBox();
    const startX = (title?.x ?? 0) + 10;
    const y = (title?.y ?? 0) + (title?.height ?? 0) / 2;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX + 20, y, { steps: 4 });
    await expect(toast).toHaveAttribute('data-swiping', 'true');
    await page.mouse.up();
    await expect(toast).not.toHaveAttribute('data-swiping');
    await expect(toast).toBeVisible();

    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX + 90, y, { steps: 6 });
    await expect(toast).toHaveAttribute('style', /--ui-toast-swipe-x: 90px/);
    await page.mouse.up();
    await expect(toast).toHaveCount(0);
  });

  test('UIC-TOAST-1.2 UIC-TOAST-4.3 expands while the region holds focus, and only then', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    await page.mouse.move(0, 0);
    const pushShort = page.locator('[data-lab-push="short"]');
    const region = page.locator('.ui-toast-region');
    await pushShort.focus();
    await page.keyboard.press('Enter');
    await expect(region).toBeVisible();
    await expect(async () => {
      await page.keyboard.press('F6');
      await expect(region).toBeFocused({ timeout: 100 });
    }).toPass();
    await expect(region).toHaveAttribute('data-expanded', 'true');
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- outlasts the timeout while the region is focused, which pauses it
    await page.waitForTimeout(2000);
    await expect(region.getByRole('alertdialog', { name: 'Copied' })).toBeVisible();

    await region.getByRole('button', { name: 'Dismiss' }).focus();
    await page.keyboard.press('Enter');
    await expect(region).toHaveCount(0);
    await pushShort.focus();
    await page.keyboard.press('Enter');
    await expect(region).toBeVisible();
    await expect(region).not.toHaveAttribute('data-expanded');
    await expect(region).toHaveCount(0, { timeout: 5000 });
  });

  test('UIC-TOAST-4.3 piles toasts and spreads them while the region is hovered', async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="action"]').click();
    await page.locator('[data-lab-push="replace"]').click();
    const region = page.locator('.ui-toast-region');
    const newer = region.getByRole('alertdialog', { name: 'Uploading 1 of 3' });
    const older = region.getByRole('alertdialog', { name: 'Row deleted' });
    await expect(older).toHaveAttribute('style', /--ui-toast-index: 1/);
    await expect(newer).toHaveAttribute('style', /--ui-toast-index: 0/);
    const newerHeight = (await newer.boundingBox())?.height ?? 0;
    await expect(older).toHaveAttribute('style', new RegExp(`--ui-toast-offset: ${newerHeight}px`));
    // Let the pile settle, then compare: piled toasts overlap; spread ones stack upwards.
    await expect
      .poll(async () => {
        const top = (await older.boundingBox())?.y ?? 0;
        const front = (await newer.boundingBox())?.y ?? 0;
        return front - top;
      })
      .toBeLessThan(newerHeight);
    await expect(region).not.toHaveAttribute('data-expanded');
    await newer.hover();
    await expect(region).toHaveAttribute('data-expanded', 'true');
    await expect
      .poll(async () => {
        const top = await older.boundingBox();
        const front = await newer.boundingBox();
        return (front?.y ?? 0) - ((top?.y ?? 0) + (top?.height ?? 0));
      })
      .toBeGreaterThanOrEqual(7);
    await lab.expectAccessible('.ui-toast-region');
  });
});

test.describe('Toast stack pointer', () => {
  for (const { name, dir, width } of [
    { name: 'left to right', dir: 'ltr', width: 1280 },
    { name: 'right to left', dir: 'rtl', width: 1280 },
    { name: 'narrow', dir: 'ltr', width: 360 },
  ]) {
    test(`UIC-TOAST-4.3 stays expanded across the gaps to the oldest toast (${name})`, async ({
      page,
      lab,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await lab.open('toast');
      await page.evaluate((value) => {
        document.documentElement.dir = value;
      }, dir);
      for (const push of ['follow-up', 'action', 'replace']) {
        await page.locator(`[data-lab-push="${push}"]`).click();
      }
      const region = page.locator('.ui-toast-region');
      const newest = region.getByRole('alertdialog', { name: 'Uploading 1 of 3' });
      const oldest = region.getByRole('alertdialog', { name: 'Import finished' });
      await expect(region.getByRole('alertdialog')).toHaveCount(3);
      await newest.hover();
      await expect(region).toHaveAttribute('data-expanded', 'true');
      // Wait for the spread to settle, then record any collapse while the pointer travels up.
      await expect
        .poll(async () => {
          const top = (await oldest.boundingBox())?.y ?? 0;
          // oxlint-disable-next-line playwright/no-wait-for-timeout -- two reads apart in time tell a settled stack from a moving one
          await page.waitForTimeout(100);
          return top - ((await oldest.boundingBox())?.y ?? 0);
        })
        .toBe(0);
      await region.evaluate((element) => {
        new MutationObserver(() => {
          if (!element.hasAttribute('data-expanded'))
            element.setAttribute('data-collapsed-once', '');
        }).observe(element, { attributes: true, attributeFilter: ['data-expanded'] });
      });
      const from = await newest.boundingBox();
      const to = await oldest.getByRole('button', { name: 'Dismiss' }).boundingBox();
      if (!from || !to) throw new Error('The toasts have no boxes');
      const x = to.x + to.width / 2;
      await page.mouse.move(x, from.y + from.height / 2);
      await page.mouse.move(x, to.y + to.height / 2, { steps: 30 });
      await expect(region).toHaveAttribute('data-expanded', 'true');
      await expect(region).not.toHaveAttribute('data-collapsed-once');
      await page.mouse.down();
      await page.mouse.up();
      await expect(oldest).toHaveCount(0);
      await expect(
        region.getByRole('alertdialog', { name: 'Review the imported rows' }),
      ).toHaveCount(1);
      await page.mouse.move(dir === 'rtl' ? width - 4 : 4, 4);
      await expect(region).not.toHaveAttribute('data-expanded');
    });
  }
});

test.describe('Toast over overlays', () => {
  for (const theme of ['light', 'dark']) {
    test(`UIC-TOAST-2.4 stacks above an open drawer and takes presses (${theme})`, async ({
      page,
      lab,
    }) => {
      await lab.open('toast', { theme });
      await page.locator('[data-lab-open="drawer"]').click();
      await expect(page.getByRole('dialog', { name: 'City list' })).toBeFocused();
      await expect(page.locator('.ui-drawer[data-lab-drawer="toast"]')).not.toHaveAttribute(
        'data-entering',
      );
      const drawer = page.locator('.ui-drawer[data-lab-drawer="toast"] .ui-drawer__panel');
      await page.locator('[data-lab-push="drawer"]').click();
      const region = page.locator('.ui-toast-region');
      const toast = region.getByRole('alertdialog', { name: 'Pushed from the drawer' });
      await expect(toast).toBeVisible();
      const undo = toast.getByRole('button', { name: 'Undo' });
      const [undoBox, drawerBox] = [await undo.boundingBox(), await drawer.boundingBox()];
      // The toast's action overlaps the drawer, so a press there proves the stacking order.
      expect(undoBox && drawerBox && undoBox.x >= drawerBox.x).toBe(true);
      const hit = await undo.evaluate((button) => {
        const box = button.getBoundingClientRect();
        const element = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return button.contains(element);
      });
      expect(hit).toBe(true);
      await undo.click();
      await expect(region.getByRole('alertdialog')).toHaveCount(0);
      await expect(drawer).toBeVisible();
      await page.locator('[data-lab-push="drawer"]').click();
      await toast.getByRole('button', { name: 'Dismiss' }).click();
      await expect(region.getByRole('alertdialog')).toHaveCount(0);
      await expect(drawer).toBeVisible();
      await lab.expectAccessible('.ui-drawer__panel');
    });
  }

  test('UIC-TOAST-2.4 reaches a toast with the keyboard from an open dialog', async ({
    page,
    lab,
  }) => {
    await lab.open('toast', { theme: 'dark' });
    await page.locator('[data-lab-open="dialog"]').click();
    const dialog = page.getByRole('dialog', { name: 'Edit city' });
    await expect(dialog).toBeVisible();
    const push = page.locator('[data-lab-push="dialog"]');
    await push.focus();
    await page.keyboard.press('Enter');
    const toast = page.getByRole('alertdialog', { name: 'Pushed from the dialog' });
    await expect(toast).toBeVisible();
    await expect(push).toBeFocused();
    const z = await page
      .locator('.ui-toast-region')
      .evaluate((region) => Number(getComputedStyle(region).zIndex));
    expect(z).toBe(160);
    await page.keyboard.press('F6');
    await expect(page.locator('.ui-toast-region')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(toast).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(toast.getByRole('button', { name: 'Undo' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(toast.getByRole('button', { name: 'Dismiss' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(toast).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(push).toBeFocused();
  });

  test('UIC-TOAST-2.4 shows toasts in a same-origin frame body', async ({ page, lab }) => {
    await lab.open('toast');
    const frame = page.frameLocator('iframe[title="Toast frame"]');
    await page.getByRole('button', { name: 'Push into the frame' }).click();
    const region = frame.getByRole('region');
    await expect(region).toContainText('Saved in the frame');
    await expect(page.locator('body > .ui-toast-region')).toHaveCount(0);
    await region.getByRole('button', { name: 'Dismiss' }).click();
    await expect(frame.getByRole('region')).toHaveCount(0);
  });
});

for (const scale of [1.5, 0.5]) {
  test(`UIC-TOAST-4.2 keeps a swiped toast under the pointer inside scale(${scale})`, async ({
    page,
    lab,
  }) => {
    await lab.open('toast');
    await page.locator('[data-lab-push="action"]').click();
    const toast = page.getByRole('alertdialog', { name: 'Row deleted' });
    await toast.evaluate((node, factor) => {
      Object.assign(node.style, { scale: String(factor) });
    }, scale);
    const title = await toast.locator('.ui-toast__title').boundingBox();
    const startX = (title?.x ?? 0) + 10;
    const y = (title?.y ?? 0) + (title?.height ?? 0) / 2;
    await page.mouse.move(startX, y);
    await page.mouse.down();
    await page.mouse.move(startX + 40 * scale, y, { steps: 6 });
    await expect(toast).toHaveAttribute('style', /--ui-toast-swipe-x: 40px/);
    await page.mouse.up();
    await expect(toast).toBeVisible();
  });
}
