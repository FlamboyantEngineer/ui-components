import { expect, test } from './fixtures.js';

test.describe('Tree lab, options', () => {
  test('UIC-TREE-6.1 matches the filter with the caller matcher', async ({ page, lab }) => {
    await lab.open('tree', { section: "Caller's matcher" });
    const area = page.locator('[data-lab-demo="caller-filter"]');
    const tree = area.getByRole('treegrid');
    const names = () =>
      tree
        .getByRole('row')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('aria-label')));
    await expect(tree.getByRole('row', { name: 'Leaf rake' })).toBeVisible();
    expect(await names()).toEqual(['Garden tools', 'Leaf rake', 'Hallway shoe rack']);
    await area.getByRole('radio', { name: 'Each term (default)' }).click();
    await expect(tree.getByRole('row', { name: 'Box grater' })).toBeVisible();
    expect(await names()).toEqual([
      'Garden tools',
      'Leaf rake',
      'Kitchen',
      'Box grater',
      'Hallway shoe rack',
    ]);
    await area.getByRole('radio', { name: 'Whole name' }).click();
    await expect(tree).toContainText('No shelf matches');
    await area.getByRole('searchbox', { name: 'Filter shelves' }).fill('hand trowel');
    await expect(tree.getByRole('row', { name: 'Hand trowel' })).toBeVisible();
    expect(await names()).toEqual(['Garden tools', 'Hand trowel']);
    await lab.expectAccessible('[data-lab-demo="caller-filter"]');
  });

  test('UIC-TREE-3.2 keeps one row selected with disallowEmptySelection', async ({ page, lab }) => {
    await lab.open('tree', { section: 'Required selection' });
    const area = page.locator('[data-lab-demo="required-selection"]');
    const tree = area.getByRole('treegrid');
    const selected = area.locator('[data-lab-output="required-selected"]');
    const row = (label: string) => tree.getByRole('row', { name: label, exact: true });
    await expect(selected).toHaveText('rake');
    await row('Leaf rake').click();
    await expect(selected).toHaveText('rake');
    await expect(row('Leaf rake')).toHaveAttribute('aria-selected', 'true');
    await row('Hand trowel').click();
    await expect(selected).toHaveText('rake, trowel');
    await row('Leaf rake').click();
    await expect(selected).toHaveText('trowel');
    await row('Hand trowel').click();
    await expect(selected).toHaveText('trowel');
    await lab.expectAccessible('[data-lab-demo="required-selection"]');
  });

  test('UIC-TREE-4.5 lays out a virtualized tree at its rowHeight', async ({ page, lab }) => {
    await lab.open('tree', { section: 'Virtualized with taller rows' });
    const tree = page.locator('[data-lab-tree="tall-rows"]');
    const first = tree.getByRole('row', { name: 'Bin 1', exact: true });
    const next = tree.getByRole('row', { name: 'Bin 1 slot 1', exact: true });
    await expect(first).toBeVisible();
    const top = (await first.boundingBox())?.y ?? 0;
    expect((await first.boundingBox())?.height).toBe(44);
    expect(((await next.boundingBox())?.y ?? 0) - top).toBe(44);
    // 240 pixels show about six rows: far fewer than the 132 rows of the tree.
    expect(await tree.getByRole('row').count()).toBeLessThan(20);
    await first.focus();
    for (let step = 0; step < 15; step += 1) await page.keyboard.press('ArrowDown');
    const focused = tree.getByRole('row', { name: 'Bin 2 slot 4', exact: true });
    await expect(focused).toBeFocused();
    await expect(focused).toBeInViewport();
    await expect(first).toHaveCount(0);
    await lab.expectAccessible('[data-lab-tree="tall-rows"]');
  });

  test('UIC-TREE-4.5 scrolls a tree in the height its container bounds, drawn in full and virtualized', async ({
    page,
    lab,
  }) => {
    await lab.open('tree', { section: 'A long collection in a panel' });
    const panel = page.locator('[data-lab-demo="long-panel"]');
    await panel.scrollIntoViewIfNeeded();
    const tree = panel.getByRole('treegrid');
    const readBox = () =>
      tree.evaluate((element) => ({
        height: element.clientHeight,
        scrolls: element.scrollHeight > element.clientHeight,
      }));
    await expect(tree).not.toHaveAttribute('data-virtualized');
    expect(await readBox()).toEqual({ height: 320, scrolls: true });
    await tree.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(tree.getByRole('row', { name: 'Item 100' })).toBeInViewport();

    await panel.getByRole('button', { name: 'Bring 300 more' }).click();
    await expect(tree).toHaveAttribute('data-virtualized', 'true');
    expect(await readBox()).toEqual({ height: 320, scrolls: true });
  });

  test('UIC-TREE-4.5 keeps a heading in view while a tree with checkboxes alone scrolls', async ({
    page,
    lab,
  }) => {
    await lab.open('tree', { section: 'Under a heading in a panel' });
    const demo = page.locator('[data-lab-demo="headed-panel"]');
    await demo.scrollIntoViewIfNeeded();
    const tree = demo.getByRole('treegrid');
    const expectHeadingStays = async (last: string) => {
      // The length of a measured tree settles as its rows are drawn, so the end is reached in steps.
      await expect(async () => {
        await tree.evaluate((element) => {
          element.scrollTop = element.scrollHeight;
        });
        await expect(tree.getByRole('row', { name: last })).toBeInViewport({ timeout: 500 });
      }).toPass();
      await expect(demo.getByText('Items on this shelf')).toBeInViewport();
      const frame = demo.locator('[data-lab-panel]');
      await expect
        .poll(() => frame.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBe(0);
    };
    await expect(tree).not.toHaveAttribute('data-virtualized');
    await expect(tree.getByRole('checkbox')).toHaveCount(60);
    await expectHeadingStays('Item 60');
    await demo.getByRole('button', { name: 'Bring 340 more' }).click();
    await expect(tree).toHaveAttribute('data-virtualized', 'true');
    await expectHeadingStays('Item 400');
  });

  test('UIC-TREE-4.5 virtualizes a tree of more than 100 rows by itself at its drawn heights', async ({
    page,
    lab,
  }) => {
    await lab.open('tree', { section: 'Virtualizing by itself' });
    const root = page.locator('[data-lab-demo="auto-virtualized"]');
    const tree = root.getByRole('treegrid', { name: 'Storage bins, 132 rows' });
    const heights = () =>
      tree
        .getByRole('row')
        .evaluateAll((rows) => rows.slice(0, 4).map((row) => row.getBoundingClientRect().height));
    await expect(tree).toHaveAttribute('data-virtualized', 'true');
    await expect(tree).toHaveAttribute('data-measured-rows', 'true');
    await tree.scrollIntoViewIfNeeded();
    expect(await tree.getByRole('row').count()).toBeLessThan(132);
    // The virtualizer can briefly mount rows with zero height while positioning them.
    await expect.poll(async () => (await heights()).filter((height) => height > 0)).toHaveLength(4);
    const measured = await heights();
    // Rows measured on the way shrink the tree from its estimate, so the end is found again.
    await expect(async () => {
      await tree.evaluate((node) => {
        const bottom = node.getBoundingClientRect().bottom + window.scrollY;
        window.scrollTo({ top: bottom - window.innerHeight });
      });
      await expect(tree.getByRole('row', { name: 'Bin 12 slot 10', exact: true })).toBeInViewport({
        timeout: 500,
      });
    }).toPass();
    expect(measured.every((height) => height === measured[0])).toBe(true);
  });

  test('UIC-TREE-4.5 gives wrapped labels their height while it draws only the rows in view', async ({
    page,
    lab,
  }) => {
    await lab.open('tree', { section: 'Virtualizing by itself' });
    const root = page.locator('[data-lab-demo="auto-virtualized"]');
    const tree = root.getByRole('treegrid', { name: 'Storage bins, 132 rows' });
    const long = tree.getByRole('row', { name: /^Bin 1 slot 7,/ });
    await long.scrollIntoViewIfNeeded();
    const height = () => long.evaluate((row) => row.getBoundingClientRect().height);
    /** The widest gap or overlap between a drawn row and the next one. */
    const misfit = () =>
      tree.getByRole('row').evaluateAll((rows) => {
        const boxes = rows
          .map((row) => row.getBoundingClientRect())
          .filter((box) => box.height > 0)
          .sort((a, b) => a.top - b.top);
        const gaps = boxes.slice(1).map((box, at) => Math.abs(box.top - (boxes[at]?.bottom ?? 0)));
        return Math.max(...gaps);
      });
    await expect.poll(height).toBeGreaterThan(0);
    const single = await height();
    await root.getByRole('button', { name: 'Wrap labels' }).click();
    await expect.poll(height).toBeGreaterThan(single * 1.4);
    await expect.poll(misfit).toBeLessThan(1);
    await expect(tree).toHaveAttribute('data-virtualized', 'true');
    expect(await tree.getByRole('row').count()).toBeLessThan(132);
    await root.getByRole('button', { name: 'Keep labels on one line' }).click();
    await expect.poll(height).toBe(single);
    await expect.poll(misfit).toBeLessThan(1);
  });
});
