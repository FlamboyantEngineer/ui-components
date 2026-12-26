import { expect, matrixCell, test, themeSegment } from './fixtures.js';

test.describe('Badge lab', () => {
  test('UIC-BADGE-1.2 UIC-BADGE-1.3 UIC-BADGE-1.4 draws every variant and tone at three heights', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const cells = page.locator('table[data-lab-matrix="variant tone size"] td[data-lab-cell]');
    expect(await cells.count()).toBe(6 * 5 * 3);
    for (const variant of ['subtle', 'solid', 'outline', 'ghost', 'link', 'status']) {
      for (const [size, height] of [
        ['sm', 18],
        ['md', 22],
        ['lg', 26],
      ] as const) {
        const box = await matrixCell(page, `variant=${variant} tone=success size=${size}`)
          .locator(`.ui-badge`)
          .boundingBox();
        expect(box?.height).toBe(height);
      }
    }
    const dot = await matrixCell(page, 'variant=status tone=danger size=md')
      .locator('.ui-badge__dot')
      .boundingBox();
    expect(dot?.width).toBe(6);
  });

  test('UIC-BADGE-1.1 UIC-BADGE-2.1 keeps badges out of the tab order and exposes statuses', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const plain = matrixCell(page, 'variant=subtle tone=info size=md').locator('.ui-badge');
    await expect(plain).not.toHaveAttribute('role');
    const status = matrixCell(page, 'variant=status tone=info size=md');
    await expect(status.getByRole('status')).toHaveText('New');
    const quiet = matrixCell(page, 'option=quiet status tone=info').locator('.ui-badge');
    await expect(quiet).not.toHaveAttribute('role');
    await expect(quiet.locator('.ui-badge__dot')).toBeVisible();
    expect(await page.locator('#lab-root .ui-badge[tabindex]').count()).toBe(0);
  });

  test('UIC-BADGE-2.2 pulses the dot of a pending status, still with reduced motion', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const demo = page.locator('[data-lab-demo="deployment"]');
    const status = demo.locator('.ui-badge');
    const dot = status.locator('.ui-badge__dot');
    await expect(status).toHaveText('Live');
    await expect(status).not.toHaveAttribute('data-pending');
    await demo.getByRole('button', { name: 'Start deployment' }).click();
    await expect(status).toHaveText('Deploying');
    await expect(status).toHaveAttribute('data-pending', 'true');
    await expect(dot).toHaveCSS('animation-name', 'ref-badge-pulse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // The base part stops every animation by its duration, so the dot keeps its full opacity.
    await expect(dot).toHaveCSS('animation-duration', '0s');
    await expect(dot).toHaveCSS('opacity', '1');
  });

  test('UIC-BADGE-2.3 names and colors each presence state', async ({ page, lab }) => {
    await lab.open('badge');
    const cell = (status: string, label: string) =>
      matrixCell(page, `status=${status} label=${label}`).locator('.ui-badge');
    const states = ['active', 'away', 'busy', 'idle'];
    for (const [index, word] of ['Active', 'Away', 'Busy', 'Idle'].entries()) {
      await expect(cell(states[index] ?? '', 'default')).toHaveText(word);
    }
    await expect(cell('away', 'custom')).toHaveText('Jon Berg, away');
    const colors = await Promise.all(
      states.map((status) =>
        cell(status, 'default')
          .locator('.ui-badge__dot')
          .evaluate((node) => getComputedStyle(node).backgroundColor),
      ),
    );
    expect(new Set(colors).size).toBe(4);
  });

  test('UIC-BADGE-3.1 UIC-BADGE-3.2 caps counts visibly and keeps the full value for readers', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const capped = matrixCell(page, 'count=capped size=md').locator('.ui-badge');
    await expect(capped.locator('.ui-badge__label')).toHaveText('9+');
    await expect(capped.locator('.ui-badge__label')).toHaveAttribute('aria-hidden', 'true');
    const spoken = capped.locator('.ui-badge__accessible-label');
    await expect(spoken).toHaveText('12');
    const hidden = await spoken.boundingBox();
    expect(hidden?.width ?? 0).toBeLessThanOrEqual(1);
    await expect(
      matrixCell(page, 'count=more size=md').locator('.ui-badge__accessible-label'),
    ).toHaveText('20 or more');
    const exact = matrixCell(page, 'count=exact size=md').locator('.ui-badge');
    await expect(exact.locator('.ui-badge__label')).not.toHaveAttribute('aria-hidden');
    await expect(exact.locator('.ui-badge__accessible-label')).toHaveCount(0);
    const zero = await matrixCell(page, 'count=zero size=sm').locator('.ui-badge').boundingBox();
    expect(zero?.width).toBeGreaterThanOrEqual(18);
    expect(await capped.evaluate((node) => getComputedStyle(node).fontVariantNumeric)).toContain(
      'tabular-nums',
    );
  });

  test('UIC-BADGE-3.3 pins overlay counts to the host corner without resizing it', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const host = page.locator('[data-lab-overlay-host="messages"]');
    const button = host.getByRole('button');
    const badge = host.locator('.ui-badge');
    await expect(badge).toHaveAttribute('data-placement', 'overlay');
    await host.scrollIntoViewIfNeeded();
    const hostBox = await host.boundingBox();
    const buttonBox = await button.boundingBox();
    const badgeBox = await badge.boundingBox();
    expect(hostBox?.width).toBe(buttonBox?.width);
    expect((badgeBox?.x ?? 0) + (badgeBox?.width ?? 0)).toBeGreaterThan(
      (buttonBox?.x ?? 0) + (buttonBox?.width ?? 0),
    );
    expect(badgeBox?.y ?? 0).toBeLessThan(buttonBox?.y ?? 0);
    expect(await badge.evaluate((node) => getComputedStyle(node).pointerEvents)).toBe('none');
    await page.mouse.click(
      (badgeBox?.x ?? 0) + (badgeBox?.width ?? 0) / 4,
      (badgeBox?.y ?? 0) + (badgeBox?.height ?? 0) - 2,
    );
    await expect(badge.locator('.ui-badge__label')).toHaveText('9+');
    await expect(button).toHaveAccessibleName('Messages, 13 unread');
  });

  test('UIC-BADGE-1.7 UIC-BADGE-4.1 draws icons beside labels and dot markers without text', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const both = matrixCell(page, 'icon=both tone=info').locator('.ui-badge');
    const start = await both.locator('.ui-badge__start-icon').boundingBox();
    const label = await both.locator('.ui-badge__label').boundingBox();
    const end = await both.locator('.ui-badge__end-icon').boundingBox();
    expect(start?.x ?? 0).toBeLessThan(label?.x ?? 0);
    expect(end?.x ?? 0).toBeGreaterThan(label?.x ?? 0);
    expect(start?.width).toBeCloseTo(14.4, 0);
    expect((await both.boundingBox())?.height).toBe(22);
    for (const [size, width] of [
      ['sm', 6],
      ['md', 8],
      ['lg', 10],
    ] as const) {
      const dot = matrixCell(page, `dot=danger size=${size}`).locator(`.ui-badge`);
      expect((await dot.boundingBox())?.width).toBe(width);
      await expect(dot.locator('.ui-badge__accessible-label')).toHaveText('Sold out marker');
    }
  });

  test('UIC-BADGE-3.4 UIC-BADGE-4.1 hides a count at zero and pins a dot to its host', async ({
    page,
    lab,
  }) => {
    await lab.open('badge');
    const demo = page.locator('[data-lab-demo="zero"]');
    const inbox = demo.locator('[data-lab-overlay-host="inbox"]');
    const button = inbox.getByRole('button');
    await expect(inbox.locator('.ui-badge__label')).toHaveText('2');
    await button.click();
    await expect(inbox.locator('.ui-badge__label')).toHaveText('1');
    await button.click();
    await expect(demo.locator('[data-lab-output="unread"]')).toHaveText('0');
    await expect(inbox.locator('.ui-badge')).toHaveCount(0);

    const host = demo.locator('[data-lab-overlay-host="dot"]');
    const dot = host.locator('.ui-badge');
    await expect(dot).toHaveAttribute('data-placement', 'overlay');
    const hostBox = await host.boundingBox();
    const dotBox = await dot.boundingBox();
    expect((dotBox?.x ?? 0) + (dotBox?.width ?? 0)).toBeGreaterThan(
      (hostBox?.x ?? 0) + (hostBox?.width ?? 0),
    );
    expect(dotBox?.y ?? 0).toBeLessThan(hostBox?.y ?? 0);
    expect(hostBox?.width).toBe((await host.getByRole('button').boundingBox())?.width);
    await lab.expectAccessible('[data-lab-demo="zero"]');
  });
});

test('UIC-BADGE-3.1 UIC-BADGE-1.2 shares count geometry and typography across appearances and selected parents in both themes', async ({
  page,
  lab,
}) => {
  await lab.open('badge');
  const section = page.getByRole('region', { name: 'Count appearances', exact: true });
  for (const theme of ['light', 'dark'] as const) {
    await themeSegment(page, theme).click();
    for (const count of ['0', '7', '12', '128']) {
      const read = async (variant: string) =>
        matrixCell(section, `variant=${variant} count=${count}`)
          .locator('.ui-badge')
          .evaluateAll((badges) =>
            badges.map((badge) => {
              const box = badge.getBoundingClientRect();
              const style = getComputedStyle(badge);
              return {
                width: box.width,
                height: box.height,
                font: `${style.fontFamily} ${style.fontSize} ${style.lineHeight}`,
                weight: style.fontWeight,
                spacing: style.letterSpacing,
                color: style.color,
                background: style.backgroundColor,
              };
            }),
          );
      const quiet = await read('subtle');
      const solid = await read('solid');
      expect(quiet).toHaveLength(4);
      expect(solid).toHaveLength(4);
      for (const styles of [quiet, solid]) {
        const [first, ...others] = styles;
        if (!first) throw new Error('No count sample rendered.');
        const { width: expectedWidth, ...expectedAppearance } = first;
        for (const { width, ...appearance } of others) {
          // Bidi inline layout rounds widths to adjacent 1/64px positions.
          expect(width).toBeCloseTo(expectedWidth, 1);
          expect(appearance).toEqual(expectedAppearance);
        }
      }
      const geometry = (style: (typeof quiet)[number] | undefined) => ({
        height: style?.height,
        font: style?.font,
        weight: style?.weight,
        spacing: style?.spacing,
      });
      expect(geometry(quiet[0])).toEqual(geometry(solid[0]));
      expect(quiet[0]?.width).toBeCloseTo(solid[0]?.width ?? 0, 1);
      expect(quiet[0]?.background).not.toBe(solid[0]?.background);
    }
  }
});

test('UIC-BADGE-1.9 collapses a label badge to a dot of its tone when a letter and an ellipsis no longer fit', async ({
  page,
  lab,
}) => {
  await lab.open('badge');
  const badge = (overflow: string, room: string) =>
    matrixCell(page, `overflow=${overflow} room=${room}`).locator('.ui-badge');
  for (const room of ['120px', '48px']) {
    await expect(badge('dot', room)).not.toHaveAttribute('data-collapsed');
  }
  for (const room of ['28px', '12px']) {
    const dot = badge('dot', room);
    await expect(dot).toHaveAttribute('data-collapsed', 'true');
    expect(await dot.boundingBox()).toMatchObject({ width: 10, height: 10 });
    await expect(dot.locator('.ui-badge__label')).toHaveText('Approved');
    await expect(badge('truncate', room)).not.toHaveAttribute('data-collapsed');
  }
  // The room coming back opens the badge again.
  const column = matrixCell(page, 'overflow=dot room=28px').locator('[data-lab-room]');
  await column.evaluate((element: HTMLElement) => {
    element.style.width = '120px';
  });
  await expect(badge('dot', '28px')).not.toHaveAttribute('data-collapsed');
});

test('UIC-BADGE-1.11 wraps a long label onto more lines in narrow room', async ({ page, lab }) => {
  await lab.open('badge');
  const cell = matrixCell(page, 'overflow=wrap room=48px');
  const badge = cell.locator('.ui-badge');
  await expect(badge).toHaveAttribute('data-overflow', 'wrap');
  await expect(badge).not.toHaveAttribute('data-collapsed');
  const label = badge.locator('.ui-badge__label');
  await expect(label).toHaveText('Approved by the review board');
  const box = await label.boundingBox();
  expect(box?.width).toBeLessThanOrEqual(48);
  // More than one line: taller than the one-line badge in the wide column.
  const wide = await matrixCell(page, 'overflow=wrap room=120px')
    .locator('.ui-badge')
    .boundingBox();
  expect(box?.height ?? 0).toBeGreaterThan(wide?.height ?? 0);
  expect(await label.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('UIC-BADGE-1.10 lets go of the first screen that showed a badge', async ({
  page,
  lab,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only the Chrome DevTools protocol collects garbage.');
  await lab.open('badge');
  const demo = page.locator('[data-lab-demo="closed-screen"]');
  const screen = await demo
    .locator('[data-lab-screen]')
    .evaluateHandle((element) => new WeakRef(element));
  await demo.getByRole('button', { name: 'Close screen' }).click();
  await expect(demo.getByRole('button', { name: 'Open screen' })).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await expect(async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    expect(await screen.evaluate((held) => held.deref() === undefined)).toBe(true);
  }).toPass({ timeout: 10_000 });
});

test('UIC-BADGE-1.1 keeps its own width in a column that stretches its items', async ({
  page,
  lab,
}) => {
  await lab.open('badge');
  const widths = await page
    .locator('#lab-root .ui-badge')
    .first()
    .evaluate((badge) => {
      const own = badge.getBoundingClientRect().width;
      const column = document.createElement('div');
      column.style.cssText = 'display:flex;flex-direction:column;width:400px';
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;width:400px';
      const inColumn = document.importNode(badge, true);
      const inGrid = document.importNode(badge, true);
      column.append(inColumn);
      grid.append(inGrid);
      badge.closest('#lab-root')?.append(column, grid);
      return [own, inColumn.getBoundingClientRect().width, inGrid.getBoundingClientRect().width];
    });
  for (const width of widths) expect(width).toBeCloseTo(widths[0] ?? 0, 0);
});

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-BADGE-1.5 drops the pill of a bare badge in every tone in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('badge', { stylesheet, section: 'Options' });
    const colors = new Set<string>();
    for (const tone of ['neutral', 'info', 'success', 'warning', 'danger']) {
      const badge = matrixCell(page, `option=bare tone=${tone}`).locator('.ui-badge');
      await expect(badge, tone).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(badge, tone).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
      await expect(badge, tone).toHaveCSS('padding-inline-start', '0px');
      colors.add(await badge.evaluate((node) => getComputedStyle(node).color));
    }
    expect(colors.size).toBe(5);
  });
}
