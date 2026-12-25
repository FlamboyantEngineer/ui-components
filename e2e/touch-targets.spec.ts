import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.js';

interface TouchCase {
  lab: string;
  selector: string;
  /** The control sits in a frame that ends its press area above and below. */
  isClipped?: boolean;
  /** What shows the controls, and lets them take a press, only while focus is in it. */
  shownByFocusIn?: string;
}

const cases: TouchCase[] = [
  { lab: 'carousel', selector: '.ui-carousel__dot' },
  { lab: 'tag-group', selector: '.ui-tag-group__remove' },
  { lab: 'grid-size-picker', selector: '.ui-grid-size-picker__cell' },
  { lab: 'message-composer', selector: ".ui-message-reference .ui-button[data-content='icon']" },
  {
    lab: 'chat-message-actions',
    selector: '.ui-chat-message .ui-chat-message-actions .ui-button',
    shownByFocusIn: '.ui-chat-message .ui-chat-message-actions',
  },
  { lab: 'combobox', selector: ':is(.ui-combobox__clear, .ui-combobox__button)', isClipped: true },
  {
    lab: 'number-field',
    selector: ':is(.ui-number-field__decrement, .ui-number-field__increment)',
    isClipped: true,
  },
  { lab: 'date-time-field', selector: '.ui-date-time-field__step', isClipped: true },
  { lab: 'rating-field', selector: '.ui-rating-field__radio', isClipped: true },
];

/** What a press 11 pixels from the middle of each control lands on, when not on the control. */
function findMisses(page: Page, { selector, isClipped = false }: TouchCase) {
  return page.locator('#lab-root').evaluate(
    (root, { selector, isClipped }) => {
      const steps = [
        [-11, 0],
        [11, 0],
        ...(isClipped
          ? []
          : [
              [0, -11],
              [0, 11],
            ]),
      ];
      const controls = [...root.querySelectorAll(selector)].filter((item) =>
        item.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
      );
      const misses = controls.flatMap((control) => {
        control.scrollIntoView({ block: 'center', inline: 'center' });
        const box = control.getBoundingClientRect();
        return steps.flatMap(([dx = 0, dy = 0]) => {
          const x = box.x + box.width / 2 + dx;
          const y = box.y + box.height / 2 + dy;
          const hit = document.elementFromPoint(x, y);
          if (hit && control.contains(hit)) return [];
          const name = control.getAttribute('aria-label') ?? control.className;
          return [`${name} ${dx},${dy}: ${hit?.className ?? 'nothing'}`];
        });
      });
      return { count: controls.length, misses };
    },
    { selector, isClipped },
  );
}

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  for (const stylesheet of ['reference', 'shadcn']) {
    for (const item of cases) {
      test(`UIC-LABS-3.15 ${item.lab} takes a press around ${item.selector} in ${stylesheet}`, async ({
        page,
        lab,
      }) => {
        await lab.open(item.lab, { stylesheet });
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        if (item.shownByFocusIn) {
          const bar = page.locator(item.shownByFocusIn).first();
          await bar.getByRole('button').first().focus();
          await expect(bar).toHaveCSS('opacity', '1');
        }
        const { count, misses } = await findMisses(page, item);
        expect(count).toBeGreaterThan(0);
        expect(misses).toEqual([]);
      });
    }
  }

  test('UIC-LABS-3.15 a calendar event keeps its middle beside its wider edges', async ({
    page,
    lab,
  }) => {
    await lab.open('calendar-view');
    const shares = await page.locator('.ui-calendar-view__event-end').evaluateAll((edges) =>
      edges.flatMap((edge) => {
        const event = edge.parentElement;
        if (!event) return [];
        const share = edge.closest('.ui-calendar-view__timed')
          ? edge.getBoundingClientRect().height / event.clientHeight
          : edge.getBoundingClientRect().width / event.clientWidth;
        return [Math.round(share * 100)];
      }),
    );
    expect(shares.length).toBeGreaterThan(0);
    expect(Math.max(...shares)).toBeLessThanOrEqual(34);
  });
});

test('UIC-LABS-3.15 changes nothing for a mouse', async ({ page, lab }) => {
  await lab.open('carousel');
  const dot = page.locator('.ui-carousel__dot').first();
  const drawn = await dot.evaluate((element) => ({
    area: getComputedStyle(element, '::after').content,
    gap: getComputedStyle(element.parentElement ?? element).columnGap,
  }));
  expect(drawn).toEqual({ area: 'none', gap: '8px' });
});
