import type { Page } from '@playwright/test';
import { expect, labTest } from './fixtures.js';

const test = labTest('chat', { section: 'Mentions from outside the chat' });

const demo = (page: Page) => page.locator('[data-lab-demo="mentions"]');
const box = (page: Page) => demo(page).getByRole('textbox', { name: 'Message' });
const pills = (page: Page) => demo(page).locator('.ui-message-composer__pill');
const status = (page: Page) => demo(page).locator('[data-lab-output="mentions-status"]');

test.describe('Chat mentions from outside', () => {
  test('UIC-CHAT-3.11 UIC-MESSAGE-COMPOSER-4.10 inserts picked people as separate pills at the caret, focuses the composer and sends their ranges', async ({
    page,
    lab,
  }) => {
    await box(page).click();
    await page.keyboard.type('Can  check it?');
    // Let the composer take the typed text first: on a slow runner an arrow press handled before
    // it lands moves the caret against the shorter text.
    await expect(box(page)).toHaveText('Can  check it?', { useInnerText: true });
    // The caret goes back between the two spaces, then focus leaves for the directory.
    for (let step = 0; step < ' check it?'.length; step += 1)
      await page.keyboard.press('ArrowLeft');
    await demo(page).getByText('Ada Lee', { exact: true }).click();
    await demo(page).getByText('Zoë Ångström', { exact: true }).click();
    await demo(page).getByRole('button', { name: 'Mention', exact: true }).click();
    await expect(box(page)).toBeFocused();
    await expect(pills(page)).toHaveText(['@Ada Lee', '@Zoë Ångström']);
    await demo(page).getByRole('button', { name: 'Mention map:C4:pin2' }).click();
    await expect(box(page)).toBeFocused();
    await expect(pills(page)).toHaveText(['@Ada Lee', '@Zoë Ångström', 'map:C4:pin2']);
    // Backspace right after a pill takes it whole.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Backspace');
    await expect(pills(page)).toHaveText(['@Ada Lee', '@Zoë Ångström']);
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText(
      'Sent "Can @Ada Lee @Zoë Ångström  check it?" with dir-ada 4–12, dir-zoe 13–26.',
    );
    await lab.expectAccessible('[data-lab-section="Mentions from outside the chat"]');
  });

  test('UIC-CHAT-3.11 refuses another conversation and a disabled composer, keeping each draft', async ({
    page,
  }) => {
    await demo(page).getByRole('button', { name: 'Mention map:B2:marker4' }).click();
    await demo(page).getByRole('button', { name: 'Mention Ada Lee in Markers' }).click();
    await expect(status(page)).toHaveText('Not inserted: other-conversation.');
    await expect(pills(page)).toHaveText(['map:B2:marker4']);
    await demo(page).getByRole('radio', { name: 'Markers' }).click();
    await expect(pills(page)).toHaveCount(0);
    await demo(page).getByText('Disable the composer').click();
    await demo(page).getByRole('button', { name: 'Mention map:D1:bridge' }).click();
    await expect(status(page)).toHaveText('Not inserted: disabled.');
    await expect(pills(page)).toHaveCount(0);
    await demo(page).getByText('Disable the composer').click();
    await demo(page).getByRole('radio', { name: 'Route' }).click();
    await expect(pills(page)).toHaveText(['map:B2:marker4']);
  });

  test('UIC-RICH-TEXT-EDITOR-3.5 keeps a caret move through a render that lands before the browser reports it', async ({
    page,
  }) => {
    await box(page).click();
    await page.keyboard.type('Pears');
    await expect(box(page)).toHaveText('Pears', { useInnerText: true });
    // The host renders (a person is ticked in the directory, without taking focus) as the arrow
    // key comes up: after the caret moved, and before the browser reports the move.
    const person = demo(page).getByRole('checkbox', { name: 'Ada Lee' });
    await person.evaluate((input: HTMLInputElement) => {
      const onKeyUp = (event: KeyboardEvent) => {
        if (event.key === 'ArrowLeft') input.click();
      };
      document.addEventListener('keyup', onKeyUp, true);
    });
    await page.keyboard.press('ArrowLeft');
    await expect(person).toBeChecked();
    await page.keyboard.type('!');
    await expect(box(page)).toHaveText('Pear!s', { useInnerText: true });
  });
});
