import type { Locator, Page } from '@playwright/test';
import { expect, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

/** Where an element's top sits below the top of its transcript's viewport. */
const offsetInView = (target: Locator) =>
  target.evaluate((node) => {
    const viewport = node.closest('.ui-scroll-region__viewport');
    if (!viewport) throw new Error('The message is outside a transcript viewport.');
    return node.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
  });
const distanceToBottom = (viewport: Locator) =>
  viewport.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop);
const transcript = (page: Page, name: string) => page.locator(`[data-lab-transcript="${name}"]`);
const viewportOf = (page: Page, name: string) =>
  transcript(page, name).locator('.ui-scroll-region__viewport');
test.describe('Chat Transcript lab: transcript behaviour', () => {
  const behaviourSections = [
    'Keyboard model',
    'Follow and anchor',
    'Interactive reply',
    'Empty conversation',
    'Older history',
    'Highlighted message',
    'Unread messages',
    'Read receipts and conversation changes',
    'Virtualized history',
  ];

  test('UIC-CHAT-TRANSCRIPT-3.1 UIC-CHAT-TRANSCRIPT-3.2 UIC-CHAT-TRANSCRIPT-3.3 moves through the feed by keyboard', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Keyboard model' });
    const feed = page.getByRole('feed', { name: 'Keyboard conversation' });
    const composer = page.getByRole('textbox', { name: 'Message the planner' });
    await composer.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(feed.locator('#k5')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(feed.locator('#k2')).toBeFocused();
    await expect(feed.locator('#k2')).toHaveAttribute('tabindex', '0');
    const link = feed.getByRole('link', { name: '9:40 ferry' });
    const copy = feed.getByRole('button', { name: 'Copy message' });
    await expect(link).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('Enter');
    await expect(link).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(copy).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(feed.locator('#k2')).toBeFocused();
    await expect(link).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('Home');
    await expect(feed.locator('#k1')).toBeFocused();
    await expect
      .poll(() => viewportOf(page, 'keyboard').evaluate((node) => node.scrollTop))
      .toBe(0);
    await page.keyboard.press('End');
    await expect(feed.locator('#k5')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(composer).toBeFocused();
  });

  test('UIC-CHAT-TRANSCRIPT-3.4 UIC-CHAT-TRANSCRIPT-3.5 pages natively and leaves for the composer on Escape', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Keyboard model' });
    const feed = page.getByRole('feed', { name: 'Keyboard conversation' });
    const viewport = viewportOf(page, 'keyboard');
    const composer = page.getByRole('textbox', { name: 'Message the planner' });
    await composer.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(feed.locator('#k5')).toBeFocused();
    const first = feed.locator('#k1');
    for (let step = 0; step < 5; step += 1) {
      if ((await offsetInView(first)) >= 0) break;
      const before = await viewport.evaluate((node) => node.scrollTop);
      const active = await feed.evaluate((node) => node.ownerDocument.activeElement?.id);
      await page.keyboard.press('PageUp');
      await expect
        .poll(() => feed.evaluate((node) => node.ownerDocument.activeElement?.id))
        .not.toBe(active);
      await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBeLessThan(before);
    }
    await expect(first).toBeFocused();
    const [row, view] = [await first.boundingBox(), await viewport.boundingBox()];
    if (!row || !view) throw new Error('The first message and its viewport must be rendered.');
    expect(row.y).toBeGreaterThanOrEqual(view.y);
    expect(row.y + row.height).toBeLessThanOrEqual(view.y + view.height);
    await page.keyboard.press('Escape');
    await expect(composer).toBeFocused();
  });

  test('UIC-CHAT-TRANSCRIPT-3.2 UIC-CHAT-TRANSCRIPT-3.5 leaves the composer focused after paging at the end', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-transcript', { section: 'Keyboard model' });
    const feed = page.getByRole('feed', { name: 'Keyboard conversation' });
    const composer = page.getByRole('textbox', { name: 'Message the planner' });
    const viewport = viewportOf(page, 'keyboard');
    await composer.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(feed.locator('#k5')).toBeFocused();
    await page.keyboard.press('Shift+ArrowUp');
    await expect(feed.locator('#k5')).toBeFocused();
    await page.keyboard.press('PageDown');
    await page.keyboard.press('Escape');
    await expect(composer).toBeFocused();
    await page.clock.runFor(500);
    await viewport.evaluate((node) => node.scrollBy({ top: -60 }));
    await page.clock.runFor(500);
    await expect.poll(() => distanceToBottom(viewport)).toBeGreaterThan(30);
    await expect(composer).toBeFocused();
  });

  test('UIC-CHAT-TRANSCRIPT-1.5 UIC-CHAT-TRANSCRIPT-3.6 can withdraw a prompt or finish an interactive reply', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Interactive reply' });
    const demo = page.locator('[data-lab-section="Interactive reply"]');
    const send = demo.getByRole('button', { name: 'Send prompt' });
    const log = demo.locator('.ui-scroll-region__viewport');
    const extent = () => log.evaluate((node) => node.scrollHeight);
    const original = await extent();
    await send.press('Enter');
    await expect.poll(extent).toBeGreaterThan(original);
    await demo.getByRole('button', { name: 'Withdraw prompt' }).press('Enter');
    await expect.poll(extent).toBe(original);
    await send.press('Enter');
    await demo.getByRole('button', { name: 'Request approval' }).press('Enter');
    const status = demo.locator('.ui-chat-transcript__announcer');
    await expect(status).toHaveText('Check ferry departures?');
    await demo.getByRole('button', { name: 'Approve', exact: true }).press('Enter');
    await expect(status).toHaveText(
      'New message from Trip Planner: The next ferry leaves at noon.',
    );
  });

  test('UIC-CHAT-TRANSCRIPT-1.2 UIC-CHAT-TRANSCRIPT-1.3 UIC-CHAT-TRANSCRIPT-3.6 follows a streaming reply and announces it once', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-transcript', { section: 'Follow and anchor' });
    const viewport = viewportOf(page, 'follow');
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    const ask = page.getByRole('textbox', { name: 'Ask in follow mode' });
    await ask.fill('How do we get to the island?');
    await ask.press('Enter');
    await page.clock.runFor(1500);
    await expect(transcript(page, 'follow').locator('#follow-reply-2')).toContainText('morning');
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    await viewport.evaluate((node) => node.scrollTo({ top: 0 }));
    const jump = transcript(page, 'follow').getByRole('button', { name: 'Jump to latest' });
    await expect(jump).toBeVisible();
    await page.clock.runFor(1500);
    expect(await viewport.evaluate((node) => node.scrollTop)).toBe(0);
    await jump.click();
    await expect(jump).toBeHidden();
    await expect(transcript(page, 'follow').locator('#follow-reply-2')).toBeFocused();
    await page.clock.runFor(1000);
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    await expect(page.locator('[data-lab-announcement="follow"]')).toHaveText(
      'Last announcement: (none yet)',
    );
    // Stopping completes the reply, which is then announced once.
    await page.getByRole('button', { name: 'Stop' }).first().click();
    await expect(page.locator('[data-lab-announcement="follow"]')).toHaveText(
      /^Last announcement: New message from Trip Planner: The morning ferry is/,
    );
  });

  test('UIC-CHAT-TRANSCRIPT-1.3 hides Jump to latest where scrolling stops short of the rounded range', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Follow and anchor' });
    const viewport = viewportOf(page, 'follow');
    const jump = transcript(page, 'follow').getByRole('button', { name: 'Jump to latest' });
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    // A browser that rounds fractional heights can report a scroll range 1.5px longer than the
    // furthest the viewport scrolls; reading `scrollHeight` 1.5px high reproduces that here.
    await viewport.evaluate((node) => {
      const read = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight')?.get;
      if (!read) throw new Error('No scrollHeight getter.');
      Object.defineProperty(node, 'scrollHeight', {
        configurable: true,
        get: () => Number(read.call(node)) + 1.5,
      });
    });
    await viewport.evaluate((node) => node.scrollTo({ top: 0 }));
    await expect(jump).toBeVisible();
    await viewport.scrollIntoViewIfNeeded();
    const box = await boxOf(viewport);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(async () => {
      await page.mouse.wheel(0, 2000);
      expect(await distanceToBottom(viewport)).toBe(1.5);
    }).toPass();
    await expect(jump).toBeHidden();
  });

  test('UIC-CHAT-TRANSCRIPT-1.5 anchors the sent message at the top while the reply fills in', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-transcript', { section: 'Follow and anchor' });
    const ask = page.getByRole('textbox', { name: 'Ask in anchor mode' });
    await ask.fill('Which beach is quietest?');
    await ask.press('Enter');
    const sent = transcript(page, 'anchor').locator('#anchor-sent-1');
    const reply = transcript(page, 'anchor').locator('#anchor-reply-2');
    // The sent message glides to the top over a few hundred milliseconds.
    await page.clock.runFor(600);
    await expect.poll(() => offsetInView(sent)).toBeCloseTo(12, 0);
    await expect(reply).toContainText('morning');
    const early = await reply.evaluate((node) => node.getBoundingClientRect().height);
    await expect.poll(() => offsetInView(sent)).toBeCloseTo(12, 0);
    await page.clock.runFor(1000);
    await expect
      .poll(() => reply.evaluate((node) => node.getBoundingClientRect().height))
      .toBeGreaterThan(early);
    await expect.poll(() => offsetInView(sent)).toBeCloseTo(12, 0);
    await expect(
      transcript(page, 'anchor').getByRole('button', { name: 'Jump to latest' }),
    ).toBeHidden();
    await viewportOf(page, 'anchor').evaluate((node) => node.scrollBy({ top: -40 }));
    await page.clock.runFor(500);
    await expect.poll(() => offsetInView(sent)).toBeCloseTo(52, 0);
  });

  test('UIC-CHAT-TRANSCRIPT-4.1 UIC-CHAT-TRANSCRIPT-4.2 loads older history while keeping the place', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-transcript', { section: 'Older history' });
    const viewport = viewportOf(page, 'history');
    await viewport.evaluate((node) => node.scrollTo({ top: 0 }));
    await expect(
      transcript(page, 'history').getByRole('progressbar', { name: 'Loading older messages' }),
    ).toBeVisible();
    const first = transcript(page, 'history').locator('#history-m61');
    const before = await offsetInView(first);
    await page.clock.runFor(800);
    await expect(transcript(page, 'history').locator('#history-m41')).toBeAttached();
    await expect.poll(() => offsetInView(first)).toBeCloseTo(before, 0);
    await expect(page.locator('[data-lab-announcement="history"]')).toHaveText(
      /older messages loaded/,
    );
  });

  test('UIC-CHAT-TRANSCRIPT-4.3 scrolls to a highlighted message, marks it and focuses it', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Highlighted message' });
    await page.getByRole('button', { name: 'Show message 3' }).click();
    const message = transcript(page, 'highlight').locator('#highlight-m3');
    await expect(message).toBeFocused();
    await expect(message).toHaveAttribute('data-highlighted', 'true');
    await expect.poll(() => offsetInView(message)).toBeGreaterThanOrEqual(0);
    await page.getByRole('button', { name: 'Clear highlight' }).click();
    await expect(message).not.toHaveAttribute('data-highlighted');
  });

  test('UIC-CHAT-TRANSCRIPT-4.4 UIC-CHAT-TRANSCRIPT-4.5 counts arrivals and jumps to the first unread message', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Unread messages' });
    const unread = transcript(page, 'unread');
    await expect(page.locator('[data-lab-read="unread"]')).toHaveText('Read up to: unread-m40');
    const bar = unread.locator('.ui-chat-transcript__unread');
    await expect(bar).toContainText('12 unread');
    await bar.getByRole('button', { name: 'Jump' }).click();
    await expect(unread.locator('#unread-m29')).toBeFocused();
    await expect
      .poll(() => offsetInView(unread.locator('.ui-chat-unread-divider')))
      .toBeCloseTo(12, 0);
    await expect(bar).toBeHidden();
    const receive = page
      .locator('[data-lab-section="Unread messages"]')
      .getByRole('button', { name: 'Receive a message' });
    await receive.click();
    await receive.click();
    await expect(unread.getByRole('button', { name: '2 new messages' })).toBeVisible();
  });

  test('UIC-CHAT-TRANSCRIPT-1.8 keeps place and new arrivals across an interactive overlay', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Unread messages' });
    const section = page.locator('[data-lab-section="Unread messages"]');
    const unread = transcript(page, 'unread');
    const viewport = viewportOf(page, 'unread');
    const jump = unread.getByRole('button', { name: 'Jump to latest' });
    await viewport.evaluate((node) =>
      node.scrollTo({ top: node.scrollHeight - node.clientHeight - 100 }),
    );
    await expect(jump).toBeVisible();
    const top = await viewport.evaluate((node) => node.scrollTop);
    await section.getByRole('button', { name: 'Check departures' }).press('Enter');
    await expect(viewport).toHaveAttribute('inert', '');
    await expect(unread.getByRole('button', { name: /Jump/ })).toHaveCount(0);
    await page.keyboard.press('Tab');
    const stop = unread.getByRole('button', { name: 'Stop checking' });
    await expect(stop).toBeFocused();
    await lab.expectAccessible('[data-lab-section="Unread messages"]');
    await section.getByRole('button', { name: 'Receive a message' }).press('Enter');
    await expect(unread.locator('.ui-chat-transcript__announcer')).toBeEmpty();
    await stop.press('Enter');
    await expect(unread).toBeFocused();
    await expect(unread.getByRole('button', { name: '1 new message' })).toBeVisible();
    await expect(unread.locator('.ui-chat-transcript__announcer')).toContainText('Ferry tickets');
    await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBe(top);
  });

  test('UIC-CHAT-TRANSCRIPT-4.1 UIC-CHAT-TRANSCRIPT-4.6 loads history and resumes reads without scrolling', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('chat-transcript', { section: 'Read receipts and conversation changes' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = page.locator('[data-lab-section="Read receipts and conversation changes"]');
    const toggle = (name: string) => demo.getByRole('checkbox', { name }).press('Space');
    const receipt = demo.locator('[data-lab-read="availability"]');
    await toggle('Enable history');
    await expect(demo.getByText('Earlier ferry times')).toBeVisible();
    await toggle('Read receipts');
    await page.clock.runFor(190);
    await toggle('Cover chat');
    await page.clock.runFor(680);
    await expect(receipt).toHaveText('Latest receipt: none');
    await toggle('Cover chat');
    await page.clock.runFor(500);
    await expect(receipt).toHaveText('Latest receipt: room-1-start');
  });

  test('UIC-CHAT-TRANSCRIPT-1.6 virtualizes five thousand messages and keeps the place on prepend', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Virtualized history' });
    const long = transcript(page, 'virtualized');
    const viewport = viewportOf(page, 'virtualized');
    await expect.poll(() => long.getByRole('article').count()).toBeLessThan(80);
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    await expect(long.locator('#long-m5000')).toBeVisible();
    await long.locator('#long-m5000').focus();
    await page.keyboard.press('Home');
    await expect(long.locator('#long-m1')).toBeFocused();
    await expect.poll(() => viewport.evaluate((node) => node.scrollTop)).toBe(0);
    await page.keyboard.press('ArrowDown');
    await expect(long.locator('#long-m2')).toBeFocused();
    await page.keyboard.press('End');
    await expect(long.locator('#long-m5000')).toBeFocused();
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight / 2 }));
    // The message drawn across the middle of the view is mounted.
    const middleMessage = () =>
      viewport.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        for (const article of node.querySelectorAll('article')) {
          const rect = article.getBoundingClientRect();
          if (rect.top <= middle && rect.bottom >= middle) {
            return { id: article.id, offset: rect.top - box.top };
          }
        }
        return null;
      });
    await expect(async () => {
      const message = await middleMessage();
      expect(Number(message?.id.replace('long-m', ''))).toBeGreaterThan(1500);
    }).toPass();
    expect(await long.getByRole('article').count()).toBeLessThan(80);

    const before = await middleMessage();
    if (!before) throw new Error('A message must sit at the middle of the viewport.');
    const section = page.locator('[data-lab-section="Virtualized history"]');
    await section.getByRole('button', { name: 'Prepend 100 older messages' }).press('Enter');
    await expect(section.locator('[data-lab-mounted="virtualized"]')).toHaveText(
      /^\d+ of 5100 messages mounted$/,
    );
    await expect(async () => {
      expect(
        Math.abs((await offsetInView(long.locator(`#${before.id}`))) - before.offset),
      ).toBeLessThanOrEqual(1);
      expect(await long.getByRole('article').count()).toBeLessThan(80);
    }).toPass();
  });

  test('UIC-CHAT-TRANSCRIPT-1.6 sizes virtual gaps in layout pixels and reaches the start inside a scaled panel', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Virtualized history' });
    const long = transcript(page, 'virtualized');
    const viewport = viewportOf(page, 'virtualized');
    const scrollHeight = () => viewport.evaluate((element) => element.scrollHeight);
    await expect.poll(() => distanceToBottom(viewport)).toBeLessThanOrEqual(1);
    const fullHeight = await scrollHeight();
    expect(fullHeight).toBeGreaterThan(100_000);

    await page.getByRole('button', { name: 'Use half size' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Use full size' })).toBeVisible();
    await expect(async () => {
      const size = await viewport.evaluate((element: HTMLElement) => ({
        rendered: element.getBoundingClientRect().height,
        layout: element.offsetHeight,
      }));
      expect(size.rendered / size.layout).toBeCloseTo(0.5);
      expect(await distanceToBottom(viewport)).toBeLessThanOrEqual(1);
      expect(Math.abs((await scrollHeight()) - fullHeight) / fullHeight).toBeLessThan(0.05);
    }).toPass();

    await viewport.evaluate((element) => element.scrollTo({ top: element.scrollHeight / 2 }));
    await expect(long.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
    await viewport.evaluate((element) => element.scrollTo({ top: 0 }));
    await expect(async () => {
      const first = await long.locator('#long-m1').evaluate((element) => {
        const viewport = element.closest('.ui-scroll-region__viewport');
        if (!viewport) throw new Error('The message is outside a transcript viewport.');
        return {
          offset: element.getBoundingClientRect().bottom - viewport.getBoundingClientRect().top,
          scrollTop: viewport.scrollTop,
        };
      });
      expect(first.offset).toBeGreaterThan(0);
      expect(first.scrollTop).toBeLessThan(20);
      expect(await long.getByRole('article').count()).toBeLessThan(80);
    }).toPass();
  });

  for (const isAway of [false, true]) {
    test(`UIC-CHAT-TRANSCRIPT-1.6 releases a batch while ${isAway ? 'reading older messages' : 'following'}`, async ({
      page,
      lab,
    }) => {
      await lab.open('chat-transcript', { section: 'Virtualized history' });
      const long = transcript(page, 'virtualized');
      const viewport = viewportOf(page, 'virtualized');
      const section = page.locator('[data-lab-section="Virtualized history"]');
      await expect(async () => {
        expect(await long.getByRole('article').count()).toBeLessThan(80);
        expect(await distanceToBottom(viewport)).toBeLessThanOrEqual(1);
      }).toPass();
      if (isAway) {
        await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight / 2 }));
        await expect(long.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
      }
      const visibleMessage = async () =>
        viewport.evaluate((node) => {
          const box = node.getBoundingClientRect();
          const middle = box.top + box.height / 2;
          // The message across the middle, or the first below it when the middle falls in a gap.
          const hit = [...node.querySelectorAll('article')].find(
            (article) => article.getBoundingClientRect().bottom >= middle,
          );
          return hit ? { id: hit.id, offset: hit.getBoundingClientRect().top - box.top } : null;
        });
      await expect(async () => expect(await visibleMessage()).not.toBeNull()).toPass();
      const before = await visibleMessage();
      if (!before) throw new Error('A message must sit at the middle of the viewport.');
      await section.getByRole('button', { name: 'Receive 100 messages' }).click();
      await expect(async () => {
        await expect(section.locator('[data-lab-mounted="virtualized"]')).toHaveText(
          /^\d+ of 5100 messages mounted$/,
        );
        expect(await long.getByRole('article').count()).toBeLessThan(80);
        if (isAway) {
          // The viewport scrolls in whole device pixels, so a fractional offset may move by under one.
          const offset = await offsetInView(long.locator(`#${before.id}`));
          expect(Math.abs(offset - before.offset)).toBeLessThanOrEqual(1);
          await expect(long.getByRole('button', { name: '100 new messages' })).toBeVisible();
        } else {
          expect(await distanceToBottom(viewport)).toBeLessThanOrEqual(1);
          await expect(long.locator('#long-batch-m5100')).toBeVisible();
        }
      }).toPass();
      await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight / 3 }));
      await expect(async () => {
        expect(await long.getByRole('article').count()).toBeLessThan(80);
        expect(await visibleMessage()).not.toBeNull();
        await expect(long.locator('#long-batch-m5001')).toHaveCount(0);
        await expect(long.locator('#long-batch-m5100')).toHaveCount(1);
      }).toPass();
    });
  }

  test('UIC-CHAT-TRANSCRIPT-1.1 shows an empty state until the first message', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Empty conversation' });
    const empty = transcript(page, 'empty');
    await expect(empty).toHaveAttribute('data-empty', 'true');
    await expect(empty.getByRole('feed')).toHaveCount(0);
    await expect(empty.locator('.ui-chat-transcript__empty')).toContainText('Ask the planner');
    await empty.getByRole('button', { name: 'Find a bakery near the harbour' }).click();
    await expect(empty).not.toHaveAttribute('data-empty');
    await expect(
      empty.getByRole('feed', { name: 'New conversation' }).locator('.ui-chat-message__content'),
    ).toHaveText('Find a bakery near the harbour');
  });

  // One test per theme: nine section scans each stay well inside the test budget on a busy runner.
  for (const theme of ['light', 'dark']) {
    test(`UIC-CHAT-TRANSCRIPT-1.1 passes axe on every behaviour case in the ${theme} theme`, async ({
      page,
      lab,
    }) => {
      await lab.open('chat-transcript', { section: 'Follow and anchor', theme });
      await viewportOf(page, 'follow').evaluate((node) => node.scrollTo({ top: 0 }));
      await expect(
        transcript(page, 'follow').getByRole('button', { name: 'Jump to latest' }),
      ).toBeVisible();
      for (const title of behaviourSections) {
        await lab.expectAccessible(`[data-lab-section="${title}"]`);
      }
    });
  }
});

const opacityOf = (locator: Locator) =>
  locator.evaluate((node) => Number(getComputedStyle(node).opacity));
const teamMessage = (page: Page, id: string) => page.locator(`[data-lab-message="${id}"]`);
test.describe('Chat Transcript lab: messages and conversation parts', () => {
  test('UIC-CHAT-TRANSCRIPT-2.4 names a message by its author and shows the absolute time in a tooltip', async ({
    page,
    lab,
  }) => {
    // Scrolling closes a tooltip, so the whole lab fits the viewport.
    await page.setViewportSize({ width: 1280, height: 6000 });
    await lab.open('chat-transcript', { section: 'Message states' });
    const message = matrixCell(page, 'from=sent state=complete').getByRole('article');
    await expect(message).toHaveAccessibleName(/^Maria Santos, Apr 20, 2026, 10:12\sAM$/);
    const time = message.locator('.ui-chat-message__time');
    await expect(time).toHaveText('18 minutes ago');
    await page.mouse.move(5, 5);
    await time.hover();
    const tooltip = page.locator('[role="tooltip"]:not([data-exiting])');
    await expect(tooltip).toHaveText(/^Apr 20, 2026, 10:12\sAM$/);
    await expect(time).toHaveAccessibleDescription(/^Apr 20, 2026, 10:12\sAM$/);
  });

  test('UIC-CHAT-TRANSCRIPT-2.6 UIC-CHAT-TRANSCRIPT-2.7 shows a grouped time and the actions on hover and focus', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Grouped positions' });
    const middle = page.locator('[data-lab-position="received-middle"]');
    await middle.scrollIntoViewIfNeeded();
    await expect(middle).toHaveAttribute('data-group-position', 'middle');
    await expect(middle.locator('.ui-chat-message__avatar')).toHaveCount(0);
    await expect(middle.locator('.ui-chat-message__author')).toHaveCount(0);
    await expect(middle).toHaveAccessibleName(/^Ana Lopez, Apr 20, 2026, 9:00\sAM$/);
    const header = middle.locator('.ui-chat-message__header');
    const actions = middle.locator('.ui-chat-message__actions');
    expect(await opacityOf(header)).toBe(0);
    expect(await opacityOf(actions)).toBe(0);
    await middle.locator('.ui-chat-message__content').hover();
    await expect(middle).toHaveAttribute('data-hovered', 'true');
    await expect.poll(() => opacityOf(header)).toBe(1);
    await expect.poll(() => opacityOf(actions)).toBe(1);
    await page.mouse.move(0, 0);
    await expect(middle).not.toHaveAttribute('data-hovered');
    await expect.poll(() => opacityOf(actions)).toBe(0);
    const copy = middle.getByRole('button', { name: 'Copy message' });
    await copy.focus();
    await expect(middle).toHaveAttribute('data-focus-within', 'true');
    await expect.poll(() => opacityOf(actions)).toBe(1);
    await expect.poll(() => opacityOf(header)).toBe(1);
    await copy.blur();
    await expect(middle).not.toHaveAttribute('data-focus-within');
  });

  test('UIC-CHAT-TRANSCRIPT-2.2 UIC-CHAT-TRANSCRIPT-2.8 UIC-CHAT-TRANSCRIPT-2.9 shows stopped replies, delivery and errors', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: ['Message states', 'Delivery'] });
    const stopped = matrixCell(page, 'from=received state=cancelled').getByRole('article');
    await expect(stopped).toHaveAttribute('data-status', 'cancelled');
    await expect(stopped.locator('.ui-chat-message__stopped')).toHaveText('Stopped');
    await expect(stopped.locator('.ui-chat-message__content')).toHaveText(
      'Checking the trail notes for the',
    );
    const failedReply = matrixCell(page, 'from=received state=error');
    await expect(failedReply.getByRole('alert')).toHaveText('The reply could not be finished.');
    await expect(failedReply.getByRole('button', { name: 'Retry' })).toBeVisible();
    for (const [delivery, label] of [
      ['sending', 'Sending'],
      ['sent', 'Sent'],
      ['delivered', 'Delivered'],
      ['read', 'Read'],
    ] as const) {
      const message = matrixCell(page, `delivery=${delivery}`).getByRole('article');
      await expect(message).toHaveAttribute('data-delivery', delivery);
      await expect(message.locator('.ui-chat-message__delivery-label')).toHaveText(label);
    }
    const failed = matrixCell(page, 'delivery=failed').getByRole('article');
    await expect(failed.locator('.ui-chat-message__delivery-label')).toHaveText('Not sent');
    await failed.getByRole('button', { name: 'Retry' }).click();
    await expect(failed).toHaveAttribute('data-delivery', 'sending');
    await expect(failed).toHaveAttribute('data-delivery', 'sent');
    await expect(failed.getByRole('button', { name: 'Retry' })).toHaveCount(0);
  });

  test('UIC-CHAT-TRANSCRIPT-2.10 UIC-CHAT-TRANSCRIPT-2.11 UIC-CHAT-TRANSCRIPT-2.12 shows edits, deletions, quotes, reactions and readers', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Group conversation' });
    await expect(teamMessage(page, 'm7').locator('.ui-chat-message__edited')).toHaveText('Edited');
    const deleted = teamMessage(page, 'm9');
    await expect(deleted).toHaveAttribute('data-deleted', 'true');
    await expect(deleted.locator('.ui-chat-message__content')).toHaveText('Message deleted');
    await expect(deleted.locator('.ui-chat-message__actions')).toHaveCount(0);
    const viewport = page.locator('[data-lab-transcript="team"] .ui-scroll-region__viewport');
    await viewport.evaluate((node) => node.scrollTo({ top: node.scrollHeight }));
    await teamMessage(page, 'm8')
      .getByRole('button', { name: 'Quote from Maria Santos: So let us meet at eight.' })
      .click();
    await expect(teamMessage(page, 'm7')).toBeInViewport();
    const reactions = teamMessage(page, 'm11').locator('.ui-chat-message__reactions');
    await reactions.getByRole('button', { name: /🎉/ }).click();
    await expect(reactions.locator('.ui-reaction-bar__count')).toHaveText('2');
    await expect(
      teamMessage(page, 'm11').getByRole('group', {
        name: 'Seen by Ana Lopez, Dee Nolan, and Eli Brandt',
      }),
    ).toBeVisible();
    await expect(
      teamMessage(page, 'm7').getByRole('group', { name: 'Seen by Cy Park' }),
    ).toBeVisible();
  });

  test('UIC-CHAT-TRANSCRIPT-5.5 lists every reader in a popover', async ({ page, lab }) => {
    await lab.open('chat-transcript', { section: 'Conversation parts' });
    const receipts = matrixCell(page, 'readers=five').getByRole('group', {
      name: 'Seen by Ana Lopez, Ben Okoro and 3 others',
    });
    await receipts.scrollIntoViewIfNeeded();
    await receipts.getByRole('button').click();
    const popover = page.locator('.ui-avatar-group__popover:not([data-entering])');
    await expect(popover.getByRole('heading', { name: '5 people' })).toBeVisible();
    await expect(popover.getByRole('listitem')).toHaveCount(5);
    await expect(popover).toContainText('Eli Brandt');
    await lab.expectAccessible('.ui-avatar-group__popover');
    await page.keyboard.press('Escape');
    await expect(page.locator('.ui-avatar-group__popover')).toHaveCount(0);
    await expect(receipts.getByRole('button')).toBeFocused();
  });

  test('UIC-CHAT-TRANSCRIPT-5.1 UIC-CHAT-TRANSCRIPT-5.2 UIC-CHAT-TRANSCRIPT-5.3 UIC-CHAT-TRANSCRIPT-5.4 shows the conversation parts', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Conversation parts' });
    for (const [day, text] of [
      ['today', 'Today'],
      ['yesterday', 'Yesterday'],
      ['earlier', 'Tuesday, April 14, 2026'],
    ] as const) {
      await expect(matrixCell(page, `day=${day}`).locator('.ui-chat-date-separator')).toHaveText(
        text,
      );
    }
    await expect(matrixCell(page, 'divider=unread')).toHaveText('New messages');
    for (const [typing, text] of [
      ['one', 'Ana Lopez is typing…'],
      ['two', 'Ana Lopez and Ben Okoro are typing…'],
      ['three or more', 'Ana Lopez and 2 others are typing…'],
      ['nobody', ''],
    ] as const) {
      await expect(matrixCell(page, `typing=${typing}`).getByRole('status')).toHaveText(text);
    }
    await expect(matrixCell(page, 'quote=static').locator('blockquote.ui-chat-quote')).toHaveText(
      'Ben Okoro Count me in. I can drive four people.',
    );
    await expect(
      matrixCell(page, 'quote=pressable').getByRole('button', {
        name: 'Quote from Ben Okoro: Count me in. I can drive four people.',
      }),
    ).toBeVisible();
  });

  test('UIC-CHAT-TRANSCRIPT-6.1 UIC-CHAT-TRANSCRIPT-6.2 lays out a group conversation by day, unread and author', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: ['Group conversation', 'Days in a time zone'] });
    const feed = page.getByRole('feed', { name: 'Team conversation' });
    const parts = await feed
      .locator('.ui-chat-date-separator, .ui-chat-unread-divider, .ui-chat-message')
      .evaluateAll((nodes) =>
        nodes.map((node) =>
          node.classList.contains('ui-chat-message')
            ? `${node.getAttribute('data-lab-message')}:${node.getAttribute('data-group-position')}`
            : (node.textContent ?? ''),
        ),
      );
    expect(parts).toEqual([
      'Yesterday',
      'm1:first',
      'm2:last',
      'm3:single',
      'm4:single',
      'm5:single',
      'Today',
      'm6:first',
      'm7:last',
      'New messages',
      'm8:first',
      'm9:middle',
      'm10:last',
      'm11:single',
      'm12:single',
    ]);
    await expect(page.locator('[data-lab-typing="team"]')).toHaveText('Cy Park is typing…');
    const losAngeles = page.locator('[data-lab-transcript="America/Los_Angeles"]');
    const tokyo = page.locator('[data-lab-transcript="Asia/Tokyo"]');
    await expect(losAngeles.locator('.ui-chat-date-separator')).toHaveCount(2);
    await expect(tokyo.locator('.ui-chat-date-separator')).toHaveCount(1);
    await expect(
      tokyo.locator('[data-group-position="first"] .ui-chat-message__content'),
    ).toHaveText('Still up?');
    await expect(
      losAngeles.locator('[data-group-position="single"] .ui-chat-message__content'),
    ).toHaveText(['Still up?', 'The bus leaves at six.', 'Set an alarm.']);
  });
});

const frameOf = (target: Locator) =>
  target.evaluate((node) => {
    const style = getComputedStyle(node);
    const viewport = node.querySelector<HTMLElement>('.ui-scroll-region__viewport');
    if (!viewport) throw new Error('The transcript has no viewport.');
    return {
      border: style.borderTopWidth,
      radius: style.borderTopLeftRadius,
      background: style.backgroundColor,
      padding: getComputedStyle(viewport).paddingTop,
    };
  });
const transcriptNamed = (page: Page, name: string) =>
  page.locator(`[data-lab-transcript="${name}"]`);

test.describe('Chat Transcript lab: frame', () => {
  test('UIC-CHAT-TRANSCRIPT-1.7 draws no frame by default, frames on request and keeps the transcript behaviour', async ({
    page,
    lab,
  }) => {
    for (const theme of ['light', 'dark']) {
      await lab.open('chat-transcript', { section: 'Frame', theme });
      for (const width of ['narrow', 'wide']) {
        const framed = transcriptNamed(page, `framed-${width}`);
        const embedded = transcriptNamed(page, `embedded-${width}`);
        await expect(framed).toHaveAttribute('data-presentation', 'framed');
        await expect(embedded).toHaveAttribute('data-presentation', 'embedded');
        const framedStyle = await frameOf(framed);
        expect(framedStyle.border).toBe('1px');
        expect(framedStyle.radius).not.toBe('0px');
        expect(framedStyle.background).not.toBe('rgba(0, 0, 0, 0)');
        expect(await frameOf(embedded)).toEqual({
          border: '0px',
          radius: '0px',
          background: 'rgba(0, 0, 0, 0)',
          padding: framedStyle.padding,
        });
        const bubble = embedded.locator(
          '.ui-chat-message[data-origin="received"] .ui-chat-message__content',
        );
        const panelBackground = await embedded.evaluate((node) => {
          const panel = node.closest('[data-lab-cell]')?.firstElementChild;
          if (!panel) throw new Error('No panel');
          return getComputedStyle(panel).backgroundColor;
        });
        expect(
          await bubble.last().evaluate((node) => getComputedStyle(node).backgroundColor),
        ).not.toBe(panelBackground);
      }
      await lab.expectAccessible('[data-lab-section="Frame"]');
    }
    const embedded = transcriptNamed(page, 'embedded-wide');
    const viewport = embedded.locator('.ui-scroll-region__viewport');
    const distanceToBottom = () =>
      viewport.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop);
    await expect.poll(distanceToBottom).toBeLessThan(2);
    await viewport.evaluate((node) => node.scrollTo({ top: 0 }));
    const jump = embedded.getByRole('button', { name: 'Jump to latest' });
    await jump.click();
    await expect.poll(distanceToBottom).toBeLessThan(2);
    const feed = embedded.getByRole('feed', { name: 'Conversation in a wide panel, embedded' });
    await expect(feed.locator('#embedded-wide-reply-4')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(feed.locator('#embedded-wide-reply-3')).toBeFocused();
    await expect(jump).toHaveCount(0);
  });

  test('UIC-CHAT-TRANSCRIPT-3.7 UIC-CHAT-TRANSCRIPT-4.1 starts over for another conversation with the same ids', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Switching conversations' });
    const demo = page.locator('[data-lab-demo="conversation-switch"]');
    const requests = demo.locator('[data-lab-output="older-requests"]');
    await expect(requests).toHaveText('Older history asked for: kitchen 1, garden 0');
    await expect(demo.locator('[data-lab-output="last-read"]')).toHaveText('Last read: kitchen m2');
    await demo.getByRole('radio', { name: 'Garden' }).click();
    await expect(requests).toHaveText('Older history asked for: kitchen 1, garden 1');
    await expect(demo.locator('[data-lab-output="last-read"]')).toHaveText('Last read: garden m2');
    await lab.expectAccessible('[data-lab-demo="conversation-switch"]');
  });
});

const heightOf = (target: Locator) =>
  target.evaluate((node) => node.getBoundingClientRect().height);
const message = (page: Page, cell: string) =>
  matrixCell(page, cell).locator('.ui-chat-message').first();
test.describe('Chat Transcript lab: options', () => {
  test('UIC-CHAT-TRANSCRIPT-2.7 UIC-CHAT-TRANSCRIPT-2.13 keeps the footer time line or collapses it until shown', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Footer time line' });
    const reserved = message(page, 'line=reserved');
    const collapsing = message(page, 'line=collapsing');
    await expect(reserved).not.toHaveAttribute('data-collapse-footer-time');
    await expect(collapsing).toHaveAttribute('data-collapse-footer-time');
    const reservedFooter = reserved.locator('.ui-chat-message__footer[data-time-only]');
    const collapsingFooter = collapsing.locator('.ui-chat-message__footer[data-time-only]');
    await collapsing.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    expect(await heightOf(reservedFooter)).toBeGreaterThan(4);
    await expect.poll(() => heightOf(collapsingFooter)).toBeLessThan(1);
    await collapsing.hover();
    await expect.poll(() => heightOf(collapsingFooter)).toBeGreaterThan(4);
    await lab.expectAccessible('[data-lab-section="Footer time line"]');
  });

  test('UIC-CHAT-TRANSCRIPT-2.13 draws the caret only on a streaming message that asks for it', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Streaming caret' });
    const caret = (cell: string) =>
      message(page, cell)
        .locator('.ui-chat-message__content')
        .evaluate((node) => getComputedStyle(node, '::after').content);
    await expect(message(page, 'caret=on status=streaming')).toHaveAttribute(
      'data-streaming-caret',
    );
    expect(await caret('caret=on status=streaming')).toBe('"▍"');
    for (const cell of ['caret=on status=complete', 'caret=off status=streaming']) {
      await expect(message(page, cell)).not.toHaveAttribute('data-streaming-caret');
      expect(await caret(cell)).toBe('none');
    }
    await expect(message(page, 'caret=off status=streaming')).toHaveAttribute('aria-busy', 'true');
  });

  test('UIC-CHAT-TRANSCRIPT-5.5 shows at most maxVisible readers before the count', async ({
    page,
    lab,
  }) => {
    await lab.open('chat-transcript', { section: 'Read receipts limit' });
    const overflow = (limit: string) =>
      matrixCell(page, `max visible=${limit}`).locator('.ui-avatar-group__overflow');
    await expect(overflow('2')).toHaveText('+3');
    await expect(overflow('default (3)')).toHaveText('+2');
    await expect(overflow('5')).toHaveCount(0);
  });

  test('UIC-CHAT-TRANSCRIPT-6.2 groups messages within maxGap', async ({ page, lab }) => {
    await lab.open('chat-transcript', { section: 'Grouping gap' });
    const positions = (gap: string) =>
      matrixCell(page, `max gap=${gap}`)
        .locator('.ui-chat-message')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-group-position')));
    expect(await positions('default (5 min)')).toEqual(['first', 'last', 'single', 'single']);
    expect(await positions('15 min')).toEqual(['first', 'middle', 'last', 'single']);
  });
});
