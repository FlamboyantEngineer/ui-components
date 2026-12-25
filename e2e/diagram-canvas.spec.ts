import type { Locator, Page } from '@playwright/test';
import { expect, labOutput, matrixCell, test, twoFrames } from './fixtures.js';
import { boxOf, drag } from './rects.js';

function plant(page: Page): Locator {
  return page.locator('[data-lab-field="plant"]');
}

function part(page: Page, name: string): Locator {
  return plant(page).getByRole('group', { name, exact: true });
}

async function centreOf(locator: Locator) {
  const box = await boxOf(locator);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Scrolls the plant's viewport into view and returns its box. */
async function viewportBox(page: Page) {
  const viewport = plant(page).locator('.ui-diagram-canvas__viewport');
  await viewport.scrollIntoViewIfNeeded();
  return await boxOf(viewport);
}

/**
 * Zooms the plant around Pump to whole and fractional zooms and compares its label with the same
 * text set natively at the zoomed size: the canvas draws vector text at its zoom, never an upscaled
 * bitmap of it.
 */
async function expectSharpZoom(page: Page, lab: { open(name: string): Promise<void> }) {
  await lab.open('diagram-canvas');
  await viewportBox(page);
  const label = part(page, 'Pump').locator('strong');
  const centre = await centreOf(label);
  await page.mouse.move(centre.x, centre.y);
  // The share of a text's ink in half tones: an upscaled bitmap smears its edges into many more.
  const halfTones = async (target: Locator) => {
    const png = (await target.screenshot({ animations: 'disabled' })).toString('base64');
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No canvas context.');
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let ink = 0;
      let half = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        const light =
          ((pixels[index] ?? 0) + (pixels[index + 1] ?? 0) + (pixels[index + 2] ?? 0)) / 3;
        if (light < 235) ink += 1;
        if (light > 60 && light < 200) half += 1;
      }
      return half / Math.max(ink, 1);
    }, png);
  };
  // The same text set natively at `scale` times the label's size, beside the canvas, for comparison.
  const setSample = (scale: number) =>
    label.evaluate((node, size) => {
      document.querySelector('[data-lab-sample="native"]')?.remove();
      const style = getComputedStyle(node);
      const sample = document.createElement('span');
      sample.textContent = node.textContent;
      Object.assign(sample.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        zIndex: '2147483647',
        background: getComputedStyle(node.closest('.ui-diagram-canvas__node') ?? node)
          .backgroundColor,
        color: style.color,
        fontFamily: style.fontFamily,
        fontWeight: style.fontWeight,
        fontSize: `${Number.parseFloat(style.fontSize) * size}px`,
        lineHeight: 'normal',
      });
      sample.dataset.labSample = 'native';
      document.body.append(sample);
    }, scale);
  const sample = page.locator('[data-lab-sample="native"]');
  // Whole and fractional zooms: wheel steps zoom around the pointer by a factor per pixel.
  for (const delta of [-300, 100, -600]) {
    const before = (await labOutput(page, 'zoom').textContent()) ?? '';
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, delta);
    await page.keyboard.up('Control');
    await expect(labOutput(page, 'zoom')).not.toHaveText(before);
    // The wheel may land over more than one frame, and the browser draws the zoomed label again a
    // frame or more after the zoom shows, so each attempt reads the zoom it compares against.
    await expect(async () => {
      const zoom = (await labOutput(page, 'zoom').textContent()) ?? '';
      await setSample(Number.parseInt(zoom, 10) / 100);
      const [zoomed, reference] = [await halfTones(label), await halfTones(sample)];
      expect(zoomed, zoom).toBeLessThan(reference * 1.15 + 0.03);
    }).toPass();
    await sample.evaluate((node) => node.remove());
  }
}

test.describe('Diagram Canvas lab', () => {
  test('UIC-DIAGRAM-CANVAS-5.1 UIC-DIAGRAM-CANVAS-5.2 cancels a pending connection when editing ends', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const edges = plant(page).locator('.ui-diagram-canvas__edge');
    const before = await edges.count();
    await plant(page).getByRole('button', { name: 'Pump, outlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
    await page.getByRole('checkbox', { name: 'Editing enabled' }).uncheck();
    await expect(plant(page)).not.toHaveAttribute('data-connecting');
    await expect(plant(page).locator('.ui-diagram-canvas__connection-preview')).toHaveCount(0);
    await part(page, 'Filter').focus();
    await page.keyboard.press('Enter');
    await expect(edges).toHaveCount(before);
    await page.getByRole('checkbox', { name: 'Editing enabled' }).check();
    await plant(page).getByRole('button', { name: 'Filter, inlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
    await expect(edges).toHaveCount(before);
    await page.keyboard.press('Escape');
    await expect(plant(page)).not.toHaveAttribute('data-connecting');
  });

  test('UIC-DIAGRAM-CANVAS-5.2 gives up a pending connection when the outline is shown or its part goes', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const edges = plant(page).locator('.ui-diagram-canvas__edge');
    const before = await edges.count();
    await plant(page).getByRole('button', { name: 'Pump, outlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
    await plant(page).getByRole('radio', { name: 'Outline' }).click();
    await expect(plant(page)).not.toHaveAttribute('data-connecting');
    await plant(page).getByRole('radio', { name: 'Diagram' }).click();
    await expect(plant(page)).not.toHaveAttribute('data-connecting');
    await part(page, 'Filter').focus();
    await page.keyboard.press('Enter');
    await expect(edges).toHaveCount(before);
    await plant(page).getByRole('button', { name: 'Pump, outlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
    await part(page, 'Pump').focus();
    await page.keyboard.press('Delete');
    await expect(part(page, 'Pump')).toHaveCount(0);
    await expect(plant(page)).not.toHaveAttribute('data-connecting');
    await expect(plant(page).locator('.ui-diagram-canvas__status')).toHaveText(
      'Connection cancelled',
    );
    await plant(page).getByRole('button', { name: 'Filter, outlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
  });

  test('UIC-DIAGRAM-CANVAS-1.1 UIC-DIAGRAM-CANVAS-6.1 UIC-DIAGRAM-CANVAS-6.4 draws every state', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const cell = (state: string, routing: string) =>
      matrixCell(page, `state=${state} routing=${routing}`);
    const resting = cell('resting', 'bezier');
    await expect(resting.getByRole('group', { name: 'Filter' })).toHaveAccessibleDescription(
      'Comes from Inlet (feed).',
    );
    await expect(resting.locator('.ui-diagram-canvas__edge')).toHaveCount(2);
    await expect(
      cell('selected', 'straight').getByRole('group', { name: 'Filter' }),
    ).toHaveAttribute('data-selected', 'true');
    await expect(
      cell('editing', 'orthogonal').getByRole('button', { name: 'Inlet, out' }),
    ).toBeVisible();
    await expect(cell('empty', 'bezier').getByText('No nodes')).toBeVisible();
    await expect(cell('outline', 'bezier').getByRole('list', { name: 'Outline' })).toContainText(
      'Leads to',
    );
    await expect(resting.locator('.ui-diagram-canvas__viewport')).toHaveCSS('overflow', 'hidden');
  });

  test('UIC-DIAGRAM-CANVAS-3.1 UIC-DIAGRAM-CANVAS-3.2 UIC-DIAGRAM-CANVAS-3.3 pans, zooms and fits', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const box = await viewportBox(page);
    const content = plant(page).locator('.ui-diagram-canvas__content');
    await expect(labOutput(page, 'zoom')).toHaveText('100%');
    const before = await content.evaluate((node) => node.style.transform);
    await drag(page, { x: box.x + 40, y: box.y + 30 }, { x: box.x + 140, y: box.y + 60 }, 5);
    await expect.poll(() => content.evaluate((node) => node.style.transform)).not.toBe(before);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -300);
    await page.keyboard.up('Control');
    await expect(labOutput(page, 'zoom')).toHaveText('200%');
    await plant(page).getByRole('button', { name: 'Zoom out' }).click();
    await expect(labOutput(page, 'zoom')).toHaveText('150%');
    await plant(page).getByRole('button', { name: 'Fit to view' }).click();
    await expect(labOutput(page, 'zoom')).toHaveText('100%');
    await part(page, 'Pump').focus();
    await page.keyboard.press('-');
    await expect(labOutput(page, 'zoom')).toHaveText('75%');
  });

  for (const scale of [1, 2]) {
    test.describe(`at device pixel ratio ${scale}`, () => {
      test.use({ deviceScaleFactor: scale });
      test('UIC-DIAGRAM-CANVAS-3.2 draws zoomed labels as sharp as text set at that size', async ({
        page,
        lab,
      }) => {
        await expectSharpZoom(page, lab);
      });
    });
  }

  test('UIC-DIAGRAM-CANVAS-3.1 UIC-DIAGRAM-CANVAS-3.2 leaves the wheel to a scrollable control until its end', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const log = page.locator('[data-lab-field="log"]');
    await log.scrollIntoViewIfNeeded();
    const view = labOutput(page, 'log-view');
    await expect(view).toHaveText('0,0 at 100%');
    const entries = log.getByRole('textbox', { name: 'Log entries' });
    const centre = await centreOf(entries);
    await page.mouse.move(centre.x, centre.y);
    await page.mouse.wheel(0, 30);
    await expect.poll(() => entries.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await expect(view).toHaveText('0,0 at 100%');
    await entries.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await page.mouse.wheel(0, 30);
    await expect(view).toHaveText('0,-30 at 100%');
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect(view).not.toContainText('at 100%');
  });

  test('UIC-DIAGRAM-CANVAS-3.1 routes an RTL wheel to the control until its end', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const entries = page.getByRole('region', { name: 'Log horizontal entries' });
    const view = labOutput(page, 'log-view');
    await entries.scrollIntoViewIfNeeded();
    await twoFrames(page);
    await expect(view).toHaveText('0,0 at 100%');
    // How far the wheel has moved the canvas; it returns to 0 when both ends have been passed.
    let panned = 0;
    for (const { position, delta, childScrolls } of [
      { position: 'start', delta: -20, childScrolls: true },
      { position: 'start', delta: 20, childScrolls: false },
      { position: 'middle', delta: -20, childScrolls: true },
      { position: 'middle', delta: 20, childScrolls: true },
      { position: 'end', delta: -20, childScrolls: false },
      { position: 'end', delta: 20, childScrolls: true },
    ] as const) {
      await test.step(`wheel ${delta} at the ${position}`, async () => {
        const start = await entries.evaluate((node, position) => {
          const range = node.scrollWidth - node.clientWidth;
          node.scrollLeft = position === 'start' ? 0 : position === 'end' ? -range : -range / 2;
          return node.scrollLeft;
        }, position);
        const centre = await centreOf(entries);
        await page.mouse.move(centre.x, centre.y);
        await page.mouse.wheel(delta, 0);
        if (!childScrolls) panned -= delta;
        await expect(async () => {
          const offset = await entries.evaluate((node) => node.scrollLeft);
          if (!childScrolls) expect(offset).toBe(start);
          else if (delta < 0) expect(offset).toBeLessThan(start);
          else expect(offset).toBeGreaterThan(start);
          await expect(view).toHaveText(`${panned},0 at 100%`);
        }).toPass();
      });
    }
  });

  test('UIC-DIAGRAM-CANVAS-2.1 routes same-side ports around both parts', async ({ page, lab }) => {
    await lab.open('diagram-canvas');
    const canvas = page.locator('[data-lab-field="same-side"]');
    await canvas.scrollIntoViewIfNeeded();
    for (const [label, part] of [
      ['back', 'Return'],
      ['drop', 'Lower'],
    ] as const) {
      const labelBox = await boxOf(canvas.getByText(label, { exact: true }));
      const partBox = await boxOf(canvas.getByRole('group', { name: part, exact: true }));
      const middle = { x: labelBox.x + labelBox.width / 2, y: labelBox.y + labelBox.height / 2 };
      const isInside =
        middle.x > partBox.x &&
        middle.x < partBox.x + partBox.width &&
        middle.y > partBox.y &&
        middle.y < partBox.y + partBox.height;
      expect(isInside).toBe(false);
    }
  });

  test('UIC-DIAGRAM-CANVAS-2.3 parts parallel edges and loops in every routing', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const states = page.locator('[data-lab-field="states"]');
    await states.scrollIntoViewIfNeeded();
    const labels = ['start', 'resume', 'retry', 'stop', 'tick', 'poll'];
    for (const routing of ['bezier', 'orthogonal', 'straight']) {
      await page.getByRole('radiogroup', { name: 'State routing' }).getByText(routing).click();
      await expect(states).toHaveAttribute('data-routing', routing);
      const centres = new Set<string>();
      for (const label of labels) {
        const box = await boxOf(states.getByText(label, { exact: true }));
        centres.add(`${Math.round(box.x + box.width / 2)},${Math.round(box.y + box.height / 2)}`);
      }
      expect(centres.size).toBe(labels.length);
      const paths = await states
        .locator('.ui-diagram-canvas__edge-path')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('d')));
      expect(new Set(paths).size).toBe(routing === 'straight' ? labels.length - 2 : labels.length);
    }
  });

  test('UIC-DIAGRAM-CANVAS-3.5 centres the view from the minimap', async ({ page, lab }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const minimap = plant(page).locator('.ui-diagram-canvas__minimap');
    await expect(minimap.locator('.ui-diagram-canvas__minimap-node')).toHaveCount(5);
    const content = plant(page).locator('.ui-diagram-canvas__content');
    const before = await content.evaluate((node) => node.style.transform);
    const box = await boxOf(minimap);
    await page.mouse.click(box.x + 8, box.y + 8);
    await expect.poll(() => content.evaluate((node) => node.style.transform)).not.toBe(before);
    await expect(labOutput(page, 'zoom')).toHaveText('100%');
  });

  test('UIC-DIAGRAM-CANVAS-4.1 UIC-DIAGRAM-CANVAS-4.2 selects by click, Shift-click and marquee', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const box = await viewportBox(page);
    await part(page, 'Pump').click();
    await expect(labOutput(page, 'selection')).toHaveText('pump');
    await part(page, 'Filter').click({ modifiers: ['ControlOrMeta'] });
    await expect(labOutput(page, 'selection')).toHaveText('pump, filter');
    const source = await centreOf(part(page, 'Source tank'));
    const pump = await centreOf(part(page, 'Pump'));
    await page.keyboard.down('Shift');
    await page.mouse.move(source.x - 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(pump.x, pump.y + 60, { steps: 5 });
    await expect(plant(page).locator('.ui-diagram-canvas__marquee')).toBeVisible();
    await page.mouse.up();
    await page.keyboard.up('Shift');
    await expect(labOutput(page, 'selection')).toHaveText('source, pump');
    await page.mouse.click(box.x + 20, box.y + box.height - 20);
    await expect(labOutput(page, 'selection')).toHaveText('none');
  });

  test('UIC-DIAGRAM-CANVAS-4.2 starts a marquee at the pointer inside a wide border', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const viewport = plant(page).locator('.ui-diagram-canvas__viewport');
    await viewport.evaluate((node) => {
      node.style.borderWidth = '12px';
    });
    const box = await viewportBox(page);
    const x = Math.round(box.x + 30);
    const y = Math.round(box.y + 30);
    await page.keyboard.down('Shift');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 40);
    const marquee = await boxOf(viewport.locator('.ui-diagram-canvas__marquee'));
    expect(Math.abs(marquee.x - x)).toBeLessThanOrEqual(1);
    expect(Math.abs(marquee.y - y)).toBeLessThanOrEqual(1);
    await page.mouse.up();
    await page.keyboard.up('Shift');
  });

  test('UIC-DIAGRAM-CANVAS-4.3 UIC-DIAGRAM-CANVAS-4.4 moves parts by pointer and keyboard on the grid', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const pump = part(page, 'Pump');
    const start = await centreOf(pump);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 20, start.y + 12, { steps: 4 });
    await expect(pump).toHaveAttribute('data-moving', 'true');
    await page.mouse.move(start.x + 33, start.y + 26, { steps: 4 });
    await page.mouse.up();
    await expect(labOutput(page, 'nodes')).toContainText('Pump 270,150;');
    await expect(pump).not.toHaveAttribute('data-moving');
    await pump.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowUp');
    await expect(labOutput(page, 'nodes')).toContainText('Pump 260,100;');
    await expect(plant(page).locator('.ui-diagram-canvas__status')).toHaveText('Pump moved');
  });

  test('UIC-DIAGRAM-CANVAS-4.3 UIC-DRAG-INTERACTIONS-1.6 selects no text while a node is dragged', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    // Text stays selectable, as under a host stylesheet without the rule: the drag keeps it off.
    await page.addStyleTag({
      content:
        '.ui-diagram-canvas__node, .ui-diagram-canvas__port { user-select: text !important; }',
    });
    await viewportBox(page);
    const start = await centreOf(part(page, 'Pump'));
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    const selected: string[] = [];
    for (const [dx, dy] of [
      [80, 0],
      [160, 40],
      [-200, 80],
      [-300, -60],
    ] as const) {
      await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
      selected.push(await page.evaluate(() => getSelection()?.toString() ?? ''));
    }
    await expect(part(page, 'Pump')).toHaveAttribute('data-moving', 'true');
    await page.mouse.up();
    expect(selected).toEqual(['', '', '', '']);
  });

  test('UIC-DIAGRAM-CANVAS-4.3 discards a move when the dragged parts are removed mid-drag', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('diagram-canvas');
    await page.clock.pauseAt(Date.now() + 1000);
    await viewportBox(page);
    const pump = part(page, 'Pump');
    await pump.click();
    await part(page, 'Filter').click({ modifiers: ['ControlOrMeta'] });
    const before = await labOutput(page, 'nodes').textContent();
    await page.getByRole('button', { name: 'Remove selected in 2 seconds' }).click();
    const start = await centreOf(pump);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 40, start.y + 30, { steps: 4 });
    await expect(pump).toHaveAttribute('data-moving', 'true');
    await page.clock.runFor(2000);
    await expect(pump).toHaveCount(0);
    await expect(plant(page).locator('[data-moving]')).toHaveCount(0);
    await page.mouse.up();
    const kept = (before ?? '').split('; ').filter((entry) => !/^(Pump|Filter) /.test(entry));
    await expect(labOutput(page, 'nodes')).toHaveText(kept.join('; '));
  });

  test('UIC-DIAGRAM-CANVAS-4.3 leaves presses and text selection to controls inside nodes', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const notes = page.locator('[data-lab-field="notes"]');
    await notes.scrollIntoViewIfNeeded();
    const positions = labOutput(page, 'note-nodes');
    await expect(positions).toHaveText('Intake 20,20; Outlet 320,60');
    await notes.getByRole('button', { name: 'Flag Intake' }).click();
    await expect(labOutput(page, 'flagged')).toHaveText('Intake');

    const field = notes.getByRole('textbox', { name: 'Intake note' });
    const box = await boxOf(field);
    await drag(
      page,
      { x: box.x + 4, y: box.y + box.height / 2 },
      { x: box.x + 74, y: box.y + box.height / 2 },
      6,
    );
    const selected = await field.evaluate(
      (input: HTMLInputElement) => (input.selectionEnd ?? 0) - (input.selectionStart ?? 0),
    );
    expect(selected).toBeGreaterThan(0);
    await expect(positions).toHaveText('Intake 20,20; Outlet 320,60');

    const title = notes.getByText('Intake', { exact: true });
    const start = await centreOf(title);
    await drag(page, start, { x: start.x + 40, y: start.y + 20 }, 4);
    await expect(positions).not.toHaveText('Intake 20,20; Outlet 320,60');
    await expect(positions).toContainText('Outlet 320,60');
  });

  test('UIC-DIAGRAM-CANVAS-5.1 UIC-DIAGRAM-CANVAS-5.2 connects ports by drag and by keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const outlet = plant(page).getByRole('button', { name: 'Source tank, outlet' });
    const from = await centreOf(outlet);
    const to = await centreOf(part(page, 'Filter'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await expect(plant(page).locator('.ui-diagram-canvas__connection-preview')).toHaveCount(1);
    await expect(plant(page)).toHaveAttribute('data-connecting', 'true');
    await page.mouse.up();
    await expect(labOutput(page, 'edges')).toContainText('source→filter');
    await plant(page).getByRole('button', { name: 'Bypass valve, outlet' }).focus();
    await page.keyboard.press('Enter');
    await expect(plant(page).locator('.ui-diagram-canvas__status')).toContainText(
      'Connecting from Bypass valve, outlet.',
    );
    await part(page, 'Filter').focus();
    await page.keyboard.press('Enter');
    await expect(labOutput(page, 'edges')).toContainText('bypass→filter');
    await expect(plant(page).locator('.ui-diagram-canvas__status')).toHaveText(
      'Connected Bypass valve to Filter',
    );
  });

  test('UIC-DIAGRAM-CANVAS-5.3 adds parts from the palette by press and by drag', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const box = await viewportBox(page);
    await plant(page).getByRole('button', { name: 'Pump', exact: true }).click();
    await expect(labOutput(page, 'nodes')).toContainText('Pump 1');
    await plant(page)
      .getByRole('button', { name: 'Tank', exact: true })
      .dragTo(plant(page).locator('.ui-diagram-canvas__viewport'), {
        targetPosition: { x: 100, y: box.height - 60 },
      });
    await expect(labOutput(page, 'nodes')).toContainText('Tank 2');
    await expect(part(page, 'Tank 2')).toBeVisible();
  });

  test('UIC-DIAGRAM-CANVAS-6.3 UIC-DIAGRAM-CANVAS-6.4 moves between connected modules and reads the outline', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const modules = page.locator('[data-lab-field="modules"]');
    await modules.getByRole('group', { name: 'Reader' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(modules.getByRole('group', { name: 'Parser' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(modules.getByRole('group', { name: 'Checker' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(labOutput(page, 'module')).toHaveText('checker');
    await modules.getByRole('radio', { name: 'Outline' }).click();
    const outline = modules.getByRole('list', { name: 'Outline' });
    await outline.getByRole('button', { name: 'Report' }).first().click();
    await expect(outline.locator('.ui-diagram-canvas__outline-item').last()).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Read only graph"]');
  });

  test('UIC-DIAGRAM-CANVAS-1.4 passes axe in the dark theme', async ({ page, lab }) => {
    await lab.open('diagram-canvas', { theme: 'dark' });
    await part(page, 'Pump').click();
    await lab.expectAccessible('[data-lab-field="plant"]');
  });
});

for (const scale of [1.5, 0.5]) {
  test(`UIC-DIAGRAM-CANVAS-3.1 UIC-DIAGRAM-CANVAS-4.3 keeps a moved node and a pan under the pointer inside scale(${scale})`, async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await plant(page).evaluate((node, factor) => {
      Object.assign(node.style, { transform: `scale(${factor})`, transformOrigin: '0 0' });
    }, scale);
    const box = await viewportBox(page);
    const pump = part(page, 'Pump');
    const start = await centreOf(pump);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    // Whole grid steps in the canvas's own pixels, so snapping keeps the node under the pointer.
    await page.mouse.move(start.x + 40 * scale, start.y + 20 * scale, { steps: 4 });
    await page.mouse.up();
    const moved = await centreOf(pump);
    expect(Math.abs(moved.x - start.x - 40 * scale)).toBeLessThanOrEqual(1);
    expect(Math.abs(moved.y - start.y - 20 * scale)).toBeLessThanOrEqual(1);
    // A pan from an empty corner carries the nodes with the pointer.
    await drag(page, { x: box.x + 6, y: box.y + 6 }, { x: box.x + 66, y: box.y + 36 }, 5);
    const panned = await centreOf(pump);
    expect(Math.abs(panned.x - moved.x - 60)).toBeLessThanOrEqual(1);
    expect(Math.abs(panned.y - moved.y - 30)).toBeLessThanOrEqual(1);
  });
}

test.describe('Diagram Canvas lab, host-owned cases', () => {
  test('UIC-DIAGRAM-CANVAS-4.3 UIC-DIAGRAM-CANVAS-4.4 UIC-DIAGRAM-CANVAS-3.1 snaps moves to the grid size and starts at the default viewport', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const demo = page.locator('[data-lab-demo="grid"]');
    const canvas = demo.locator('[data-lab-field="grid"]');
    await expect(labOutput(page, 'grid-viewport')).toHaveText('60,90 at 150%');
    const mixer = canvas.getByRole('group', { name: 'Mixer', exact: true });
    await mixer.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await expect(labOutput(page, 'grid-nodes')).toContainText('Mixer 1,1;');
    await demo.getByRole('radio', { name: '25 pixels' }).click();
    await mixer.focus();
    await page.keyboard.press('ArrowRight');
    await expect(labOutput(page, 'grid-nodes')).toContainText('Mixer 25,0;');
    await demo.getByRole('radio', { name: '10 pixels (default)' }).click();
    await mixer.focus();
    await page.keyboard.press('ArrowRight');
    await expect(labOutput(page, 'grid-nodes')).toContainText('Mixer 40,0;');
    await expect(labOutput(page, 'grid-viewport')).toHaveText('60,90 at 150%');
  });

  test('UIC-DIAGRAM-CANVAS-4.1 UIC-DIAGRAM-CANVAS-6.4 follows a selection and view owned by the host', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const demo = page.locator('[data-lab-demo="controlled"]');
    const canvas = demo.locator('[data-lab-field="controlled"]');
    const node = (name: string) => canvas.getByRole('group', { name, exact: true });
    await expect(labOutput(page, 'controlled-selection')).toHaveText('heater');
    await expect(canvas.locator('.ui-diagram-canvas__node[data-selected]')).toHaveCount(1);
    await demo.getByRole('button', { name: 'Select Heater and Cooler' }).click();
    await expect(labOutput(page, 'controlled-selection')).toHaveText('heater, cooler');
    await expect(canvas.locator('.ui-diagram-canvas__node[data-selected]')).toHaveCount(2);
    await node('Mixer').click();
    await expect(labOutput(page, 'controlled-selection')).toHaveText('mixer');
    await demo.getByRole('button', { name: 'Show the outline' }).click();
    await expect(labOutput(page, 'controlled-view')).toHaveText('outline');
    const selectedItems = canvas.locator('.ui-diagram-canvas__outline-item[data-selected]');
    await expect(selectedItems).toHaveCount(1);
    await expect(selectedItems).toContainText('Mixer');
    await demo.getByRole('button', { name: 'Clear selection' }).click();
    await expect(selectedItems).toHaveCount(0);
    await canvas.getByRole('radio', { name: 'Diagram' }).click();
    await expect(labOutput(page, 'controlled-view')).toHaveText('canvas');
    await lab.expectAccessible('[data-lab-demo="controlled"]');
  });

  test('UIC-DIAGRAM-CANVAS-2.1 UIC-DIAGRAM-CANVAS-2.3 draws parallel routes from the exported helper', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    const demo = page.locator('[data-lab-demo="route"]');
    const paths = async () => [
      await labOutput(page, 'route-forth').textContent(),
      await labOutput(page, 'route-back').textContent(),
    ];
    for (const route of ['straight', 'orthogonal', 'bezier']) {
      await demo.getByRole('radio', { name: route }).click();
      await demo.getByRole('radio', { name: '0', exact: true }).click();
      const [together] = await paths();
      await demo.getByRole('radio', { name: '12' }).click();
      const [forth, back] = await paths();
      expect(forth).not.toBe(together);
      expect(forth).not.toBe(back);
      await expect(demo.locator('path[data-route]')).toHaveCount(2);
    }
    await lab.expectAccessible('[data-lab-demo="route"]');
  });
});

test('UIC-DIAGRAM-CANVAS-3.5 holds the view while a pointer trembles near the minimap edge', async ({
  page,
  lab,
}) => {
  await lab.open('diagram-canvas');
  const canvas = page
    .locator('.ui-diagram-canvas')
    .filter({ has: page.locator('.ui-diagram-canvas__minimap') })
    .first();
  const minimap = canvas.locator('.ui-diagram-canvas__minimap');
  await minimap.scrollIntoViewIfNeeded();
  const box = await boxOf(minimap);
  const content = canvas.locator('.ui-diagram-canvas__minimap-viewport');
  const start = async () => Number(await content.getAttribute('x'));
  const [x, y] = [box.x + 4, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 1, y);
  const first = await start();
  for (let turn = 0; turn < 12; turn += 1) await page.mouse.move(x + (turn % 2), y);
  expect(Math.abs((await start()) - first)).toBeLessThan(20);
  await page.mouse.up();
});

test('UIC-DIAGRAM-CANVAS-3.3 fits every node clear of the minimap', async ({ page, lab }) => {
  await lab.open('diagram-canvas', { section: 'Selection and view from outside' });
  const canvas = page.locator('.ui-diagram-canvas').first();
  const minimap = canvas.locator('.ui-diagram-canvas__minimap');
  const expectClear = async () => {
    const map = await boxOf(minimap);
    for (const node of await canvas.locator('.ui-diagram-canvas__node').all()) {
      const box = await boxOf(node);
      expect(box.y + box.height <= map.y || box.x + box.width <= map.x).toBe(true);
    }
  };
  await expectClear();
  await canvas.getByRole('button', { name: 'Fit to view' }).click();
  await expectClear();
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test('UIC-DIAGRAM-CANVAS-3.2 zooms the diagram, not the page, with a pinch that starts on a node', async ({
    page,
    lab,
  }) => {
    await lab.open('diagram-canvas');
    await viewportBox(page);
    const pump = part(page, 'Pump');
    const before = await boxOf(pump);
    const { x, y } = await centreOf(pump);
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', spreads: number[]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: spreads.map((spread, id) => ({ x: x + spread, y, id })),
      });
    await touch('touchStart', [-20]);
    await touch('touchStart', [-20, 20]);
    for (const spread of [25, 30]) await touch('touchMove', [-spread, spread]);
    await touch('touchEnd', []);
    await expect.poll(async () => (await boxOf(pump)).width / before.width).toBeCloseTo(1.5, 1);
    // The node keeps its place under the point between the fingers.
    const after = await centreOf(pump);
    expect(after.x).toBeCloseTo(x, 0);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  });
});
