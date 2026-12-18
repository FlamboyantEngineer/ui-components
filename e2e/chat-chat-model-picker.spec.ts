import type { Locator, Page } from '@playwright/test';
import { expect, matrix, matrixCell, test, waitForLab } from './fixtures.js';
const demo = (page: Page, name: string) =>
  matrix(page, 'chat-model-picker').locator(`[data-lab-demo="${name}"]`);
const cell = (page: Page, state: string) =>
  matrixCell(matrix(page, 'chat-model-picker'), `state=${state}`);
const picker = (scope: Locator) => scope.getByRole('button', { name: /^Model:/ });
test.describe('Chat Model Picker lab', () => {
  test('UIC-CHAT-23.9 floats sparkles in the Ultra fill without step dots and stills them when animation is off', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const stepped = demo(page, 'stepped-slider');
    const running = () =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation instanceof CSSAnimation &&
                animation.effect instanceof KeyframeEffect &&
                animation.effect.target instanceof Element &&
                animation.effect.target.matches('.ui-chat-model-picker__slider-sparkle'),
            ).length,
      );
    await picker(stepped).click();
    const slider = page.locator('.ui-chat-model-picker__slider');
    await expect(slider).toHaveAttribute('data-fill', 'sparkles');
    await expect(slider.locator('.ui-chat-model-picker__slider-mark')).toHaveCount(0);
    expect(await running()).toBe(8);
    await page.getByRole('slider', { name: 'Effort' }).press('ArrowLeft');
    await expect(slider).toHaveAttribute('data-fill', 'gradient');
    await expect(slider.locator('.ui-chat-model-picker__slider-mark')).toHaveCount(6);
    await page.getByRole('slider', { name: 'Effort' }).press('ArrowRight');
    await page.keyboard.press('Escape');
    await expect(slider).toBeHidden();
    await stepped.getByText('Animate', { exact: true }).click();
    await expect(stepped.getByRole('switch', { name: 'Animate' })).not.toBeChecked();
    await picker(stepped).click();
    await expect(slider).toHaveAttribute('data-fill', 'sparkles');
    await expect(slider).not.toHaveAttribute('data-animated');
    expect(await running()).toBe(0);
    await lab.expectAccessible('.ui-menu-popover');
  });

  test('UIC-CHAT-23.10 glides the thumb and fill to a pressed step unless animation is off', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const stepped = demo(page, 'stepped-slider');
    const slider = page.locator('.ui-chat-model-picker__slider');
    const effort = page.getByRole('slider', { name: 'Effort' });
    // Every transition the thumb and fill start, recorded as it starts so a slow run misses none.
    await page.evaluate(() => {
      const root = document.documentElement;
      root.dataset['glides'] = '';
      document.addEventListener('transitionrun', (event) => {
        if (
          event.target instanceof Element &&
          event.target.matches(
            '.ui-chat-model-picker__slider-thumb, .ui-chat-model-picker__slider-fill',
          )
        )
          root.dataset['glides'] = `${root.dataset['glides'] ?? ''} ${event.propertyName}`;
      });
    });
    const gliding = () =>
      page.evaluate(() => {
        const root = document.documentElement;
        const started = (root.dataset['glides'] ?? '').split(' ').filter(Boolean).sort();
        root.dataset['glides'] = '';
        return started;
      });
    const pressStep = async (step: number, steps: number) => {
      const box = await page.locator('.ui-chat-model-picker__slider-track').boundingBox();
      if (!box) throw new Error('The slider track has no box.');
      await page.mouse.click(box.x + (box.width * step) / (steps - 1), box.y + box.height / 2);
    };
    await picker(stepped).click();
    await expect(slider).toHaveAttribute('data-animated', 'true');
    await gliding();
    await pressStep(1, 6);
    await expect(effort).toHaveAttribute('aria-valuetext', 'Medium');
    await expect.poll(gliding).toEqual(['left', 'width']);
    await page.keyboard.press('Escape');
    await stepped.getByText('Animate', { exact: true }).click();
    await expect(stepped.getByRole('switch', { name: 'Animate' })).not.toBeChecked();
    await picker(stepped).click();
    await gliding();
    await pressStep(4, 6);
    await expect(effort).toHaveAttribute('aria-valuetext', 'Max');
    expect(await gliding()).toEqual([]);
  });

  test('UIC-CHAT-22.3 closes its open menu when the composer becomes disabled', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const disabling = demo(page, 'disabling');
    await page.clock.install();
    await disabling.getByRole('button', { name: 'Disable the composer in 2 seconds' }).click();
    const trigger = picker(disabling);
    await trigger.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await page.clock.runFor(2100);
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeDisabled();
    await disabling.getByRole('button', { name: 'Enable it' }).click();
    await expect(trigger).toBeEnabled();
    await expect(menu).toHaveCount(0);
    await expect(disabling.locator('[data-lab-output="disabling-model"]')).toHaveText('balanced');
    await lab.expectAccessible('[data-lab-demo="disabling"]');
  });
  test('UIC-MESSAGE-COMPOSER-2.1 leaves the composer at rest after a model or effort is chosen', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const scope = demo(page, 'composer');
    const frame = scope.locator('.ui-message-composer');
    const look = () =>
      frame.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.borderColor} ${style.outlineStyle}`;
      });
    const atRest = await look();
    for (const item of [/^Deep/, /^Medium/]) {
      await picker(scope).click();
      await page.getByRole('menuitemradio', { name: item }).click();
      await expect(page.getByRole('menu')).toHaveCount(0);
      await expect(picker(scope)).toBeFocused();
      await expect(scope.getByRole('textbox')).not.toBeFocused();
      expect(await look()).toBe(atRest);
    }
    await scope.getByRole('textbox').click();
    expect(await look()).not.toBe(atRest);
  });
  test('UIC-CHAT-23.4 UIC-CHAT-24.2 chooses a model and an effort by keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const controlled = demo(page, 'controlled');
    const trigger = picker(controlled);
    await expect(trigger).toHaveAccessibleName('Model: Swift, Low effort');
    await expect(trigger).toHaveText('Swift · Low');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const menu = page.getByRole('menu', { name: 'Model: Swift, Low effort' });
    await expect(menu.getByRole('menuitemradio', { name: /^Swift/ })).toBeFocused();
    await page.keyboard.type('d');
    await expect(menu.getByRole('menuitemradio', { name: /^Deep/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAccessibleName('Model: Deep, High effort');
    await expect(controlled.locator('[data-lab-output="reported"]')).toHaveText(
      'model deep, effort high',
    );
    await page.keyboard.press('ArrowUp');
    const reopened = page.getByRole('menu', { name: 'Model: Deep, High effort' });
    await expect(reopened.getByRole('menuitem', { name: 'More models' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(reopened.getByRole('menuitemradio', { name: /^High/ })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(reopened.getByRole('menuitemradio', { name: /^Medium/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(controlled.locator('[data-lab-output="effort"]')).toHaveText('medium');
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAccessibleName('Model: Deep, Medium effort');
  });
  test('UIC-CHAT-23.1 UIC-CHAT-23.2 UIC-CHAT-23.3 shows the efforts only while the model takes one', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const trigger = picker(cell(page, 'with efforts'));
    await expect(trigger).toHaveAttribute('data-has-effort', 'true');
    await trigger.click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('group')).toHaveText([/^Model/, /^Effort/]);
    await expect(menu.getByRole('menuitemradio', { name: /^Deep New/ })).toBeVisible();
    await expect(
      menu.getByRole('group', { name: 'Effort' }).locator('.ui-menu-item__label'),
    ).toHaveText(['Low', 'Medium Recommended', 'High 2× usage']);
    await menu.getByRole('menuitem', { name: 'More models' }).click();
    const more = page.getByRole('menu', { name: 'More models' });
    const max = more.getByRole('menuitemradio', { name: /^Max/ });
    await expect(max).toHaveAttribute('aria-disabled', 'true');
    await expect(max).toContainText('Not available in this workspace');
    await more.getByRole('menuitemradio', { name: /^Classic/ }).click();
    await expect(menu).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName('Model: Classic');
    await expect(trigger).not.toHaveAttribute('data-has-effort');
    await trigger.click();
    await expect(page.getByRole('menu').getByRole('group')).toHaveText([/^Model/]);
    await page.keyboard.press('Escape');
    await picker(cell(page, 'without efforts')).click();
    await expect(page.getByRole('menu').getByRole('group')).toHaveText([/^Model/]);
    await page.keyboard.press('Escape');
    await expect(picker(cell(page, 'disabled'))).toBeDisabled();
  });
  test('UIC-CHAT-23.5 UIC-CHAT-23.6 opens the efforts and the More models from their items, in either order', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const submenus = demo(page, 'submenus-menu');
    const trigger = picker(submenus);
    await expect(trigger).toHaveAttribute('data-menu-style', 'submenus');
    await trigger.click();
    const menu = page.getByRole('menu', { name: /^Model:/ });
    await expect(menu.locator('.ui-menu-item__label')).toHaveText([
      'Swift',
      'Balanced',
      'Deep New',
      'Effort',
      'More models',
    ]);
    await menu.getByRole('menuitem', { name: 'Effort Medium' }).hover();
    const efforts = page.getByRole('menu', { name: 'Effort Medium' });
    await expect(efforts.locator('.ui-menu-section__description')).toHaveText(
      'More effort gives more thorough replies, but takes longer.',
    );
    await efforts.getByRole('menuitemradio', { name: /^High/ }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(trigger).toHaveAccessibleName('Model: Balanced, High effort');
    await submenus.getByRole('radio', { name: 'more, models, effort' }).click();
    await trigger.click();
    await expect(page.getByRole('menu').locator('.ui-menu-item__label')).toHaveText([
      'More models',
      'Swift',
      'Balanced',
      'Deep New',
      'Effort',
    ]);
    await page.keyboard.press('Escape');
  });
  test('UIC-CHAT-23.7 chooses the effort along the slider while the menu stays open', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-model-picker');
    const sliderDemo = demo(page, 'submenus-slider');
    const trigger = picker(sliderDemo);
    await trigger.click();
    const slider = page.getByRole('slider', { name: 'Effort' });
    await expect(slider).toHaveAttribute('aria-valuetext', 'Medium');
    await page.keyboard.press('Tab');
    await expect(slider).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuetext', 'High');
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(trigger).toHaveAccessibleName('Model: Balanced, High effort');
    const track = page.locator('.ui-chat-model-picker__slider-track');
    const box = await track.boundingBox();
    if (!box) throw new Error('The slider track has no box');
    await page.mouse.click(box.x + 2, box.y + box.height / 2);
    await expect(slider).toHaveAttribute('aria-valuetext', 'Low');
    await expect(trigger).toHaveAccessibleName('Model: Balanced, Low effort');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
  });
  test('UIC-CHAT-24.3 keeps the chosen model and effort across a reload', async ({ page, lab }) => {
    await lab.open('chat-model-picker');
    const trigger = picker(demo(page, 'persisted'));
    await expect(trigger).toHaveAccessibleName('Model: Swift, Low effort');
    await trigger.click();
    await page.getByRole('menuitemradio', { name: /^Deep/ }).click();
    await trigger.click();
    await page.getByRole('menuitemradio', { name: /^Medium/ }).click();
    await expect(trigger).toHaveAccessibleName('Model: Deep, Medium effort');
    await page.reload();
    await waitForLab(page);
    await expect(picker(demo(page, 'persisted'))).toHaveAccessibleName(
      'Model: Deep, Medium effort',
    );
  });
  for (const theme of ['light', 'dark']) {
    test(`UIC-CHAT-22.2 UIC-CHAT-23.1 UIC-CHAT-23.7 passes axe with the menu open in the ${theme} theme`, async ({
      page,
      lab,
    }) => {
      await lab.open('chat-model-picker', theme === 'dark' ? { theme } : {});
      await lab.expectAccessible();
      await picker(cell(page, 'with efforts')).click();
      const popover = page.locator('.ui-menu-popover');
      await expect(popover).toBeVisible();
      await expect(popover).not.toHaveAttribute('data-entering');
      await lab.expectAccessible('.ui-menu-popover');
      await page.keyboard.press('Escape');
      await picker(demo(page, 'submenus-slider')).click();
      await expect(page.getByRole('slider', { name: 'Effort' })).toBeVisible();
      await expect(popover).not.toHaveAttribute('data-entering');
      await lab.expectAccessible('.ui-menu-popover');
    });
  }
});
