import type { Locator, Page } from '@playwright/test';
import { expect, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

function inspector(page: Page) {
  return page.getByRole('region', { name: 'Inspector', exact: true });
}

function frame(page: Page, name: string) {
  return page.locator(`[data-lab-frame="${name}"]`);
}

/** Scrolls the separator into view and presses its middle, holding the button. */
async function press(page: Page, separator: Locator) {
  await separator.scrollIntoViewIfNeeded();
  const rect = await boxOf(separator);
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y };
}

test.describe('Dock Panel lab', () => {
  test('UIC-DOCK-PANEL-1.7 UIC-DOCK-PANEL-1.8 grows the foot upward into the panel, as wide as the panel', async ({
    page,
    lab,
  }) => {
    // The whole lab: the menu's height depends on where the page is scrolled to.
    await lab.open('dock-panel');
    const demo = frame(page, 'user-menu');
    const foot = demo.locator('.ui-dock-panel-user-menu');
    const caret = foot.locator('.ui-dock-panel-user-menu__caret');
    await expect(caret).toHaveCSS('rotate', '180deg');
    await demo.getByRole('button', { name: 'Maria Santos Engineer' }).click();
    const popover = page.locator('.ui-dock-panel-user-menu__popover');
    await expect(popover.getByRole('menu', { name: 'Account actions' })).toBeVisible();
    await expect(popover).not.toHaveAttribute('data-entering');
    const anchor = await boxOf(foot);
    const surface = await boxOf(popover);
    expect(Math.abs(surface.width - anchor.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(surface.x - anchor.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(surface.y + surface.height - anchor.y)).toBeLessThanOrEqual(1);
    // It stays clear of the separator on the panel's inner edge.
    const separator = await boxOf(demo.getByRole('separator', { name: /^Resize/ }));
    expect(surface.x + surface.width).toBeLessThanOrEqual(separator.x + 0.5);
    // It continues the foot's band: the panel's surface, no corners or shadow, the line on top.
    const panel = demo.locator('.ui-dock-panel');
    const panelColor = await panel.evaluate((node) => getComputedStyle(node).backgroundColor);
    await expect(popover).toHaveCSS('background-color', panelColor);
    await expect(popover).toHaveCSS('box-shadow', 'none');
    await expect(popover).toHaveCSS('border-top-left-radius', '0px');
    await expect(popover).toHaveCSS('border-top-width', '1px');
    await expect(demo.locator('.ui-dock-panel__user')).toHaveCSS(
      'border-top-color',
      'rgba(0, 0, 0, 0)',
    );
    await expect(caret).toHaveCSS('rotate', 'none');
    const modes = popover.getByRole('group', { name: 'Theme' });
    const dark = modes.getByRole('menuitemradio', { name: 'Dark appearance' });
    await dark.click();
    await expect(dark).toHaveAttribute('aria-checked', 'true');
    const label = await boxOf(modes.locator('.ui-dock-panel-user-appearance__label'));
    const cell = await boxOf(dark);
    expect(cell.x).toBeGreaterThan(label.x + label.width);
    expect(cell).toMatchObject({ width: 28, height: 28 });
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);

    const rail = frame(page, 'user-menu-collapsed');
    // The collapsed rail keeps its 4 px above the avatar but draws no line there.
    await expect(rail.locator('.ui-dock-panel__user')).toHaveCSS('border-top-width', '0px');
    await expect(rail.locator('.ui-dock-panel__user')).toHaveCSS('padding-top', '4px');
    await expect(demo.locator('.ui-dock-panel__user')).toHaveCSS('border-top-width', '1px');
    await rail.getByRole('button', { name: 'Account menu for Maria Santos' }).click();
    await expect(rail.locator('.ui-dock-panel')).toHaveAttribute('data-expanded', 'true');
    await expect(page.getByRole('menu', { name: 'Account actions' })).toBeVisible();
  });

  test('UIC-DOCK-PANEL-1.8 reaches the appearance modes with the arrow keys', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'User menu' });
    await frame(page, 'user-menu').getByRole('button', { name: 'Maria Santos Engineer' }).focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Account actions' });
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await menu.getByRole('menuitem', { name: 'File a Bug Report' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitemradio', { name: 'Light appearance' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    const dark = menu.getByRole('menuitemradio', { name: 'Dark appearance' });
    await expect(dark).toBeFocused();
    await expect(dark).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('.ui-dock-panel-user-menu__popover')).not.toHaveAttribute(
      'data-entering',
    );
    await lab.expectAccessible('.ui-dock-panel-user-menu__popover');
  });

  test('UIC-DOCK-PANEL-1.7 keeps the user menu inside a panel shorter than it, scrolling', async ({
    page,
    lab,
  }) => {
    // The whole lab, for a page scrolled down to the demo.
    await lab.open('dock-panel');
    const demo = frame(page, 'user-menu-short');
    await demo.getByRole('button', { name: 'Maria Santos Engineer' }).click();
    const popover = page.locator('.ui-dock-panel-user-menu__popover');
    await expect(popover.getByRole('menu', { name: 'Account actions' })).toBeVisible();
    await expect(popover).not.toHaveAttribute('data-entering');
    await expect(popover).toHaveAttribute('data-placement', 'top');
    const panel = await boxOf(demo.locator('.ui-dock-panel'));
    const surface = await boxOf(popover);
    expect(surface.y).toBeGreaterThanOrEqual(panel.y - 1);
    expect(surface.y + surface.height).toBeLessThanOrEqual(panel.y + panel.height + 1);
    const overflow = await popover.evaluate((node) => node.scrollHeight - node.clientHeight);
    expect(overflow).toBeGreaterThan(0);
    // It takes all the room between the panel's top and its foot, on a page scrolled this far.
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const foot = await boxOf(demo.locator('.ui-dock-panel__user'));
    expect(Math.abs(surface.y - panel.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(surface.y + surface.height - foot.y)).toBeLessThanOrEqual(2);
  });

  test('UIC-DOCK-PANEL-1.7 UIC-PRIMITIVES-3.3 opens the user menu at its full height however far the page is scrolled', async ({
    page,
    lab,
  }) => {
    await page.setViewportSize({ width: 1200, height: 800 });
    await lab.open('dock-panel', { section: 'User menu' });
    await page.addStyleTag({
      content: 'body::before, body::after { content: ""; display: block; height: 1200px }',
    });
    const demo = frame(page, 'user-menu');
    const button = demo.getByRole('button', { name: 'Maria Santos Engineer' });
    await demo.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(600);
    await button.click();
    const popover = page.locator('.ui-dock-panel-user-menu__popover');
    await expect(popover).not.toHaveAttribute('data-entering');
    const overflow = await popover.evaluate((node) => node.scrollHeight - node.clientHeight);
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(popover.getByRole('menuitem').first()).toBeInViewport({ ratio: 1 });
  });

  test('UIC-DOCK-PANEL-1.1 UIC-DOCK-PANEL-1.2 UIC-DOCK-PANEL-1.3 lays out every edge and state from the reference sheet', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Positions and states' });
    for (const position of ['start', 'end', 'bottom']) {
      const expanded = matrixCell(page, `position=${position} state=expanded`);
      const panel = expanded.locator('.ui-dock-panel');
      await expect(panel).toHaveCSS('flex-direction', 'column');
      const strip = panel.locator('.ui-dock-panel__strip');
      const toggle = panel.getByRole('button', { name: /^Collapse/ });
      // The toggle sits beside the strip, outside it, on the same row.
      const stripBox = await boxOf(strip);
      const toggleBox = await boxOf(toggle);
      expect(toggleBox.x).toBeGreaterThanOrEqual(stripBox.x + stripBox.width - 1);
      expect(
        Math.abs(toggleBox.y + toggleBox.height / 2 - (stripBox.y + stripBox.height / 2)),
      ).toBeLessThan(2);
      expect(
        await strip.evaluate(
          (node, toggleNode) => node.contains(toggleNode),
          await toggle.elementHandle(),
        ),
      ).toBe(false);

      const collapsed = matrixCell(page, `position=${position} state=collapsed`);
      const rail = collapsed.locator('.ui-dock-panel');
      await expect(rail).toHaveCSS('flex-direction', 'column');
      const railBox = await boxOf(rail);
      expect(Math.round(position === 'bottom' ? railBox.height : railBox.width)).toBe(40);
      const expand = rail.getByRole('button', { name: /^Expand/ });
      const launcher = rail.getByRole('button', { name: /^Outline/ });
      const expandBox = await boxOf(expand);
      const launcherBox = await boxOf(launcher);
      if (position === 'bottom') {
        expect(expandBox.x + expandBox.width).toBeLessThanOrEqual(launcherBox.x + 1);
        await expect(launcher).toHaveCSS('writing-mode', 'horizontal-tb');
      } else {
        expect(expandBox.y + expandBox.height).toBeLessThanOrEqual(launcherBox.y + 1);
        await expect(launcher).toHaveCSS('writing-mode', 'vertical-rl');
        // Read bottom to top: the icon sits below the label, upright.
        const icon = await boxOf(launcher.locator('.ui-dock-panel__launcher-icon'));
        const label = await boxOf(launcher.locator('.ui-dock-panel__launcher-label'));
        expect(icon.y).toBeGreaterThan(label.y);
        await expect(launcher.locator('.ui-dock-panel__launcher-icon')).toHaveCSS(
          'writing-mode',
          'horizontal-tb',
        );
        await expect(launcher).not.toHaveAttribute('aria-hidden');
      }
    }
  });

  for (const stylesheet of ['reference', 'shadcn']) {
    test(`UIC-DOCK-PANEL-3.2 paints an opaque separator with two edge lines in ${stylesheet}`, async ({
      page,
      lab,
    }) => {
      await lab.open('dock-panel', {
        section: 'Positions and states',
        stylesheet,
        theme: stylesheet === 'shadcn' ? 'dark' : 'light',
      });
      for (const [position, axis, edge] of [
        ['start', 'inline', 'inline-end'],
        ['end', 'inline', 'inline-start'],
        ['bottom', 'block', 'block-start'],
      ]) {
        const cell = matrixCell(page, `position=${position} state=expanded`);
        const panel = cell.getByRole('region');
        const separator = panel.getByRole('separator', { name: /^Resize/ });
        const [canvasFill, panelFill, handleFill] = await separator.evaluate((handle) => {
          const dock = handle.closest('.ui-dock-panel');
          const context = new OffscreenCanvas(1, 1).getContext('2d');
          if (!dock || !context) throw new Error('Cannot read the dock separator colors');
          return [document.documentElement, dock, handle].map((element) => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = getComputedStyle(element).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            return Array.from(context.getImageData(0, 0, 1, 1).data);
          });
        });
        expect(handleFill?.[3]).toBe(255);
        expect(handleFill).not.toEqual(canvasFill);
        expect(handleFill).not.toEqual(panelFill);
        await expect(separator).toHaveCSS(`border-${axis}-start-width`, '1px');
        await expect(separator).toHaveCSS(`border-${axis}-end-width`, '1px');
        await expect(panel).toHaveCSS(`border-${edge}-color`, 'rgba(0, 0, 0, 0)');
      }
    });
  }

  test('UIC-DOCK-PANEL-1.2 UIC-DOCK-PANEL-1.3 caps counts at 9+ and keeps the full count accessible', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Positions and states' });
    const expanded = matrixCell(page, 'position=end state=expanded');
    const activity = expanded.getByRole('tab', { name: /Activity/ });
    await expect(activity).toContainText('9+');
    await expect(activity).toHaveAccessibleDescription('128 items');
    const collapsed = matrixCell(page, 'position=end state=collapsed');
    const launcher = collapsed.getByRole('button', { name: 'Activity (End collapsed)' });
    await expect(launcher.locator('.ui-dock-panel__count')).toHaveText('9+');
    await expect(launcher).toHaveAccessibleDescription('128 items');
    await expect(
      collapsed.getByRole('button', { name: 'People (End collapsed)' }),
    ).toHaveAccessibleDescription('3 items');
  });

  test('UIC-DOCK-PANEL-2.2 UIC-DOCK-PANEL-2.3 UIC-DOCK-PANEL-2.4 switches by keyboard, collapses and expands with focus following', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Workspace' });
    const panel = inspector(page);
    const properties = panel.getByRole('tab', { name: 'Properties', exact: true });
    await properties.focus();
    await page.keyboard.press('ArrowRight');
    const search = panel.getByRole('tab', { name: 'Search', exact: true });
    await expect(search).toHaveAttribute('aria-selected', 'true');
    await page.locator('[data-lab-input="search"]').fill('Quarterly');
    await search.focus();
    await page.keyboard.press('End');
    await expect(panel.getByRole('tab', { selected: true })).toContainText('Activity');
    await page.keyboard.press('Home');
    await expect(properties).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Tab');
    const toggle = panel.getByRole('button', { name: 'Collapse Inspector' });
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(panel).not.toHaveAttribute('data-expanded');
    await expect(panel.getByRole('button', { name: 'Expand Inspector' })).toBeFocused();
    await page.keyboard.press('Tab');
    const launchers = panel.getByRole('toolbar', { name: 'Inspector panes' });
    await expect(launchers.getByRole('button', { name: 'Properties' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(launchers.getByRole('button', { name: 'Search' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(launchers.getByRole('button', { name: 'Activity' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(launchers.getByRole('button', { name: 'Properties' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(panel).toHaveAttribute('data-expanded', 'true');
    await expect(search).toBeFocused();
    await expect(page.locator('[data-lab-input="search"]')).toHaveValue('Quarterly');
    await lab.expectAccessible();
  });

  test('UIC-DOCK-PANEL-2.5 scrolls the tab strip freely with the wheel and fades its hidden edges', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Overflow' });
    const panel = frame(page, 'overflow-expanded').locator('.ui-dock-panel');
    const list = panel.getByRole('tablist');
    const selected = panel.getByRole('tab', { selected: true });
    await expect(selected).toContainText('Change history');
    // The selected tab shows clear of both fades.
    await expect
      .poll(async () => {
        const tab = await boxOf(selected);
        const strip = await boxOf(list);
        return tab.x >= strip.x + 26 - 1 && tab.x + tab.width <= strip.x + strip.width - 26 + 1;
      })
      .toBe(true);
    const fades = panel.locator('.ui-dock-panel__fade');
    await expect(fades.first()).toBeVisible();
    await expect(fades.first()).toHaveCSS('width', '26px');
    // A vertical wheel scrolls it sideways, with no snapping, and keeps the offset.
    await list.evaluate((node) => {
      // The stylesheet glides the list; the test puts it back at once.
      node.scrollTo({ left: 0, behavior: 'instant' });
    });
    await expect(panel.locator('.ui-dock-panel__fade[data-edge="start"]')).toBeHidden();
    await list.hover();
    await page.mouse.wheel(0, 37);
    await expect.poll(() => list.evaluate((node) => node.scrollLeft)).toBe(37);
    await expect(panel.locator('.ui-dock-panel__fade[data-edge="start"]')).toBeVisible();
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- proves the scroll position stays put once scrolling settles
    await page.waitForTimeout(200);
    expect(await list.evaluate((node) => node.scrollLeft)).toBe(37);
    expect(await list.evaluate((node) => getComputedStyle(node).scrollSnapType)).toBe('none');
    await expect(panel.locator('.ui-tabs__scroll-button')).toHaveCount(0);
  });

  test('UIC-DOCK-PANEL-2.5 draws no fades by default', async ({ page, lab }) => {
    await lab.open('dock-panel', { section: 'Overflow' });
    const panel = frame(page, 'overflow-expanded-plain').locator('.ui-dock-panel');
    const list = panel.getByRole('tablist');
    const selected = panel.getByRole('tab', { selected: true });
    await expect(selected).toContainText('Change history');
    await expect(panel.locator('.ui-dock-panel__fade')).toHaveCount(0);
    await expect
      .poll(async () => {
        const tab = await boxOf(selected);
        const strip = await boxOf(list);
        return tab.x >= strip.x - 1 && tab.x + tab.width <= strip.x + strip.width + 1;
      })
      .toBe(true);
  });

  test('UIC-DOCK-PANEL-2.5 reveals the selected tab when the panel expands', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Overflow' });
    const panel = frame(page, 'overflow-collapsed').locator('.ui-dock-panel');
    const rail = panel.getByRole('toolbar');
    // A short rail keeps its labels and scrolls natively.
    expect(await rail.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
    await expect(rail.getByRole('button', { name: 'Reviewers' })).toHaveText(/Reviewers/);
    await panel.getByRole('button', { name: 'Expand Project collapsed' }).click();
    const list = panel.getByRole('tablist');
    const selected = panel.getByRole('tab', { selected: true });
    await expect(selected).toContainText('Change history');
    // The strip glides to the tab (scroll-behavior: smooth), so the place is read once it settles.
    await expect
      .poll(async () => {
        const tab = await boxOf(selected);
        const strip = await boxOf(list);
        return tab.x >= strip.x + 25 && tab.x + tab.width <= strip.x + strip.width - 25;
      })
      .toBe(true);
  });

  test('UIC-DOCK-PANEL-3.1 UIC-DOCK-PANEL-3.2 UIC-DOCK-PANEL-3.4 resizes the main content in the same frame and saves once', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Workspace' });
    const panel = inspector(page);
    const main = frame(page, 'workspace').locator(':scope > div').first();
    const separator = panel.getByRole('separator', { name: 'Resize Inspector' });
    const before = await boxOf(panel);
    await page.evaluate(() => {
      // Firefox keeps an own `setItem` on the storage as an item, so the prototype counts writes.
      const writes: string[] = [];
      const original = Storage.prototype.setItem;
      Object.assign(window, { writes });
      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        writes.push(key);
        original.call(this, key, value);
      };
    });
    const { x, y } = await press(page, separator);
    for (const step of [10, 20, 30, 40]) await page.mouse.move(x - step, y);
    // The panel and the content beside it share one frame's geometry.
    const geometry = await page.evaluate(() => {
      const root = document.querySelector('[data-lab-frame="workspace"]');
      const panelNode = root?.querySelector('.ui-dock-panel');
      const mainNode = root?.firstElementChild;
      return panelNode && mainNode
        ? mainNode.getBoundingClientRect().right - panelNode.getBoundingClientRect().left
        : Number.NaN;
    });
    expect(Math.abs(geometry)).toBeLessThanOrEqual(1);
    await expect(panel).toHaveAttribute('data-resizing', 'true');
    await page.mouse.up();
    await expect(panel).not.toHaveAttribute('data-resizing');
    const after = await boxOf(panel);
    expect(Math.round(after.width - before.width)).toBe(40);
    expect((await boxOf(main)).width).toBeGreaterThan(0);
    const writes = await page.evaluate(() => window.writes ?? []);
    expect(writes.filter((key) => key.endsWith(':size'))).toHaveLength(1);
    await expect(page.locator('[data-lab-output="workspace"]')).toHaveText(
      `size ${String(Math.round(after.width))}px`,
    );
  });

  test('UIC-DOCK-PANEL-3.3 expands a collapsed panel in the same drag, in both reading directions', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Drag to expand' });
    for (const rtl of [false, true]) {
      const host = frame(page, rtl ? 'drag-rtl' : 'drag');
      const panel = host.locator('.ui-dock-panel');
      const separator = panel.getByRole('separator');
      await separator.scrollIntoViewIfNeeded();
      await expect(separator).toHaveAttribute('tabindex', '-1');
      await expect(panel).not.toHaveAttribute('data-expanded');
      const { x, y } = await press(page, separator);
      // Toward the main content: leftward for an end panel, rightward right to left.
      const toward = rtl ? 1 : -1;
      await page.mouse.move(x + toward * 5, y);
      await expect(panel).toHaveAttribute('data-expanded', 'true');
      await expect.poll(async () => Math.round((await boxOf(panel)).width)).toBe(245);
      await page.mouse.move(x + toward * 65, y, { steps: 4 });
      await expect.poll(async () => Math.round((await boxOf(panel)).width)).toBe(305);
      await page.mouse.up();
      const output = page.locator(`[data-lab-output="${rtl ? 'drag-rtl' : 'drag'}"]`);
      await expect(output).toHaveText('ended at 305px');
      await expect(separator).toHaveAttribute('tabindex', '0');
      await panel.getByRole('button', { name: /^Collapse/ }).click();
    }
  });

  test('UIC-DOCK-PANEL-3.4 cancels a drag on lost capture and rolls a controlled host back', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Controlled' });
    const panel = page.getByRole('region', { name: 'Navigator', exact: true });
    const separator = panel.getByRole('separator');
    const before = Math.round((await boxOf(panel)).width);
    await separator.evaluate((node) => {
      node.addEventListener('pointerdown', (event) => {
        if (event instanceof PointerEvent) window.pressedPointer = event.pointerId;
      });
    });
    const { x, y } = await press(page, separator);
    await page.mouse.move(x + 50, y, { steps: 3 });
    await expect.poll(async () => Math.round((await boxOf(panel)).width)).toBe(before + 50);
    // The browser cancels the gesture, as when a touch turns into a page scroll.
    await separator.evaluate((node) => {
      const pointerId = window.pressedPointer;
      node.dispatchEvent(
        new PointerEvent('pointercancel', { bubbles: true, pointerId, isPrimary: true }),
      );
    });
    await expect(panel).not.toHaveAttribute('data-resizing');
    await expect.poll(async () => Math.round((await boxOf(panel)).width)).toBe(before);
    await page.mouse.up();
    await expect(page.locator('[data-lab-output="controlled-ends"]')).toHaveText(
      '0 ends, 1 cancels',
    );
  });

  test('UIC-DOCK-PANEL-3.2 resizes a bottom panel by keyboard and follows a scaled pointer', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Bottom panel' });
    const panel = page.getByRole('region', { name: 'Console', exact: true });
    const separator = panel.getByRole('separator', { name: 'Resize Console' });
    await expect(separator).toHaveAttribute('aria-orientation', 'horizontal');
    await separator.focus();
    await page.keyboard.press('ArrowUp');
    await expect(separator).toHaveAttribute('aria-valuenow', '160');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(separator).toHaveAttribute('aria-valuenow', '158');
    await page.keyboard.press('End');
    await expect(separator).toHaveAttribute('aria-valuenow', '240');
    await page.keyboard.press('Home');
    await expect(separator).toHaveAttribute('aria-valuenow', '100');
    await frame(page, 'console').evaluate((node: HTMLElement) => {
      node.style.transform = 'scale(0.5)';
      node.style.transformOrigin = '0 0';
    });
    const { x, y } = await press(page, separator);
    await page.mouse.move(x, y - 20, { steps: 2 });
    await page.mouse.up();
    // Twenty viewport pixels are forty of the panel's own under a half scale.
    await expect(separator).toHaveAttribute('aria-valuenow', '140');
  });

  test('UIC-DOCK-PANEL-3.5 restores the selection and size after a reload', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Workspace' });
    const panel = inspector(page);
    await panel.getByRole('tab', { name: /People/ }).click();
    const separator = panel.getByRole('separator', { name: 'Resize Inspector' });
    await separator.focus();
    await page.keyboard.press('ArrowLeft');
    await page.reload();
    await expect(inspector(page).getByRole('tab', { selected: true })).toContainText('People');
    expect(Math.round((await boxOf(inspector(page))).width)).toBe(330);
  });

  test('UIC-DOCK-PANEL-2.4 follows launcher order after reordering and removing a pane', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('dock-panel', { section: 'Changing launchers' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = frame(page, 'changing-launchers');
    const panel = demo.getByRole('region', { name: 'Workspace resources', exact: true });
    await demo.getByRole('button', { name: 'Reverse launchers' }).press('Enter');
    await demo.getByRole('button', { name: 'Remove Files in one second' }).press('Enter');
    const files = panel.getByRole('button', { name: 'Files' });
    await files.focus();
    await expect(files).toBeFocused();
    await page.clock.runFor(1000);
    await expect(files).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Links' })).toBeFocused();
    await demo.getByRole('button', { name: 'Restore Files' }).press('Enter');
    await files.press('Enter');
    await expect(panel.getByRole('tab', { name: 'Files' })).toBeFocused();
  });

  test('UIC-DOCK-PANEL-2.4 moves focus when the focused launcher becomes disabled', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('dock-panel', { section: 'Changing launchers' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = frame(page, 'changing-launchers');
    const panel = demo.getByRole('region', { name: 'Workspace resources', exact: true });
    await demo.getByRole('button', { name: 'Disable Files in one second' }).press('Enter');
    const files = panel.getByRole('button', { name: 'Files' });
    await files.focus();
    await expect(files).toBeFocused();
    await page.clock.runFor(1000);
    await expect(files).toBeDisabled();
    await expect(panel.getByRole('button', { name: 'Notes' })).toBeFocused();
  });

  test('UIC-DOCK-PANEL-4.1 opens a pane in a drawer on a narrow frame', async ({ page, lab }) => {
    await lab.open('dock-panel', { section: 'Narrow frame and external controls' });
    const panel = page.getByRole('region', { name: 'Helper', exact: true });
    await expect(panel).toHaveAttribute('data-overlay', 'true');
    await panel.getByRole('button', { name: 'Links' }).click();
    const dialog = page.getByRole('dialog', { name: 'Links' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('textbox', { name: 'Link draft' }).fill('Kept');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(panel.getByRole('button', { name: 'Links' })).toBeFocused();
    await page.getByRole('button', { name: 'Widen the frame' }).click();
    await expect(panel).not.toHaveAttribute('data-overlay');
    await panel.getByRole('tab', { name: /Links/ }).click();
    await expect(panel.getByRole('textbox', { name: 'Link draft' })).toHaveValue('Kept');
  });

  test('UIC-DOCK-PANEL-2.3 keeps the scroll position and frames of a pane as it moves', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Narrow frame and external controls' });
    const panel = page.getByRole('region', { name: 'Helper', exact: true });
    const launcher = panel.getByRole('button', { name: 'History' });
    const pane = page.locator('.ui-dock-panel__content', { hasText: 'Change 60' });
    const scrollTop = () => pane.evaluate((node) => node.scrollTop);
    const dialog = page.getByRole('dialog', { name: 'History' });
    await launcher.click();
    await expect(dialog).toBeFocused();
    await pane.evaluate(async (node) => {
      const frame = document.createElement('iframe');
      frame.title = 'Preview';
      frame.srcdoc = '<p>Preview</p>';
      const loaded = new Promise((resolve) => {
        frame.addEventListener('load', resolve, { once: true });
      });
      frame.addEventListener('load', () => {
        frame.dataset.loads = String(Number(frame.dataset.loads ?? 0) + 1);
      });
      node.append(frame);
      await loaded;
      node.scrollTop = 900;
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(launcher).toBeFocused();
    await launcher.click();
    await expect(dialog).toBeFocused();
    expect(await scrollTop()).toBe(900);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Widen the frame' }).click();
    await panel.getByRole('tab', { name: 'History' }).click();
    await expect(pane).toBeVisible();
    expect(await scrollTop()).toBe(900);
    await expect(pane.locator('iframe')).toHaveAttribute('data-loads', '1');
  });

  test('UIC-DOCK-PANEL-2.3 keeps the scroll position of a pane that moves while hidden', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Narrow frame and external controls' });
    const panel = page.getByRole('region', { name: 'Helper', exact: true });
    const pane = page.locator('.ui-dock-panel__content', { hasText: 'Change 60' });
    const scrollTop = () => pane.evaluate((node) => node.scrollTop);
    // Set, not wheeled: Firefox moves a pane by a page at most for one turn of the wheel.
    const scrollTo = (top: number) =>
      pane.evaluate((node, value) => {
        node.scrollTop = value;
      }, top);
    const showInDrawer = async (name: string) => {
      await panel.getByRole('button', { name }).click();
      await expect(page.getByRole('dialog', { name })).toBeFocused();
    };
    const closeDrawer = async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    };
    // Read in the drawer, then another pane, then the first again.
    await showInDrawer('History');
    await scrollTo(400);
    await expect.poll(scrollTop).toBe(400);
    await closeDrawer();
    await showInDrawer('Links');
    await closeDrawer();
    await showInDrawer('History');
    expect(await scrollTop()).toBe(400);
    await closeDrawer();

    // Read docked, then in the drawer once the frame is narrow, then docked again.
    await page.getByRole('button', { name: 'Widen the frame' }).click();
    await panel.getByRole('tab', { name: 'History' }).click();
    await expect.poll(scrollTop).toBe(400);
    await scrollTo(150);
    await expect.poll(scrollTop).toBe(150);
    await page.getByRole('button', { name: 'Narrow the frame' }).click();
    await showInDrawer('History');
    expect(await scrollTop()).toBe(150);
    await closeDrawer();
    await page.getByRole('button', { name: 'Widen the frame' }).click();
    await expect(pane).toBeVisible();
    expect(await scrollTop()).toBe(150);
  });

  test('UIC-DOCK-PANEL-3.6 stays collapsed while the layout has no room, and expands again with it', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: 'Collapsed by the layout' });
    const panel = page.getByRole('region', { name: 'Outline', exact: true });
    await expect(panel).toHaveAttribute('data-collapse-forced', 'true');
    await expect(panel.getByRole('button', { name: 'Expand Outline' })).toBeDisabled();
    await expect(panel.getByRole('separator')).toHaveCount(0);
    await page.getByRole('button', { name: 'Widen the layout' }).click();
    await expect(panel).not.toHaveAttribute('data-collapse-forced');
    await expect(panel).toHaveAttribute('data-expanded', 'true');
    await panel.getByRole('button', { name: 'Collapse Outline' }).click();
    // Collapsed by the reader, it has no separator to drag either.
    await expect(panel.getByRole('separator')).toHaveCount(0);
  });

  test('UIC-DOCK-PANEL-1.1 is as tall as its selected pane in a host with no height, and fills a host with one', async ({
    page,
    lab,
  }) => {
    await lab.open('dock-panel', { section: ['Workspace', 'Content-sized host'] });
    const panel = page.getByRole('region', { name: 'Tasks', exact: true });
    const button = page.getByRole('button', { name: 'New task' });
    await expect(button).toBeVisible();
    const rect = await boxOf(panel);
    const end = await boxOf(button);
    expect(end.y + end.height).toBeLessThanOrEqual(rect.y + rect.height);
    const workspace = await boxOf(frame(page, 'workspace'));
    expect(Math.round((await boxOf(inspector(page))).height)).toBe(Math.round(workspace.height));
  });
});

test('UIC-DOCK-PANEL-1.6 UIC-DOCK-PANEL-2.6 reveals panes from the rail footer and external controls in both layouts', async ({
  page,
  lab,
}) => {
  await lab.open('dock-panel', { section: 'Narrow frame and external controls' });
  const demo = frame(page, 'narrow');
  const panel = demo.getByRole('region', { name: 'Helper', exact: true });
  const footer = panel.getByRole('button', { name: 'Show tips' });
  const reveal = demo.getByRole('button', { name: 'Reveal links' });
  await expect(panel).toHaveAttribute('data-overlay', 'true');
  await footer.scrollIntoViewIfNeeded();
  const railBox = await boxOf(panel);
  const footerBox = await boxOf(footer);
  expect(railBox.y + railBox.height - footerBox.y - footerBox.height).toBeLessThan(8);
  await footer.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Tips' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(footer).toBeFocused();
  await reveal.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Links' });
  await drawer.getByRole('button', { name: 'Reveal again' }).press('Enter');
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(reveal).toBeFocused();
  await page.getByRole('button', { name: 'Widen the frame' }).press('Enter');
  await expect(panel).toHaveAttribute('data-expanded', 'true');
  await expect(footer).toHaveCount(0);
  await demo.getByRole('button', { name: 'Close', exact: true }).press('Enter');
  await expect(footer).toBeVisible();
  await demo.getByRole('button', { name: 'Select tips' }).press('Enter');
  await expect(panel.getByRole('button', { name: 'Tips', exact: true })).toHaveAttribute(
    'data-selected',
    'true',
  );
  await reveal.press('Enter');
  await reveal.press('Enter');
  await expect(reveal).toBeFocused();
  await expect(panel.getByRole('tabpanel', { name: /Links/ })).toBeVisible();
});

test('UIC-DOCK-PANEL-2.6 UIC-DOCK-PANEL-3.5 leaves each workspace intact when a drag changes keys', async ({
  page,
  lab,
}) => {
  await lab.open('dock-panel', { section: 'Switch workspaces during a drag' });
  const demo = page.locator('[data-lab-demo="switch-workspace"]');
  const panel = demo.getByRole('region', { name: 'Workspace panel' });
  await expect(panel).not.toHaveAttribute('data-expanded');
  const { x, y } = await press(page, panel.getByRole('separator'));
  await page.mouse.move(x - 32, y);
  await expect(demo.getByRole('status')).toHaveText('Workspace B, cancelled drags 1');
  await page.mouse.up();
  await expect(panel).toHaveAttribute('data-expanded', 'true');
  await demo.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(panel).not.toHaveAttribute('data-expanded');
  await demo.getByRole('button', { name: 'Open Notes, select Files and close' }).click();
  await expect(panel.getByRole('button', { name: 'Files' })).toHaveAttribute(
    'data-selected',
    'true',
  );
  await expect(panel).not.toHaveAttribute('data-expanded');
});
