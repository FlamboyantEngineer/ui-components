import { expect, labTest, matrixCell, test as bareTest } from './fixtures.js';

const test = labTest('mini-app');

test.describe('Mini App lab', () => {
  test('UIC-MINI-APP-2.2 UIC-MINI-APP-2.3 UIC-MINI-APP-3.1 runs the calculator with a host capability and saves its inputs', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="calculator"]');
    await expect(demo.locator('.ui-mini-app')).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Loan payment calculator"]');
    await expect(app.locator('#payment')).toHaveText('$372.86');
    await app.getByLabel('Amount').fill('12000');
    await app.getByLabel('Years').fill('3');
    await app.getByRole('button', { name: 'Calculate' }).click();
    await expect(app.locator('#payment')).toHaveText('$356.96');
    await expect(demo.locator('[data-lab-output="calls"]')).toHaveText('2');
    await expect(demo.locator('[data-lab-output="calculator-state"]')).toHaveText(
      '{"amount":12000,"rate":4.5,"years":3}',
    );
    await lab.expectAccessible('[data-lab-demo="calculator"]');
  });

  test('UIC-MINI-APP-1.2 UIC-MINI-APP-2.1 isolates the mini-app from the host page and its storage', async ({
    page,
  }) => {
    await expect(page.locator('[data-lab-demo="calculator"] .ui-mini-app')).toHaveAttribute(
      'data-status',
      'ready',
    );
    const handle = await page.locator('iframe[title="Loan payment calculator"]').elementHandle();
    const frame = await handle?.contentFrame();
    if (!frame) throw new Error('No mini-app frame.');
    const reach = await frame.evaluate(() => {
      // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
      const attempt = (read: () => string | number) => {
        try {
          return String(read());
        } catch {
          return 'blocked';
        }
      };
      const bridge: unknown = 'miniApp' in window ? window.miniApp : undefined;
      return {
        origin: window.origin,
        parentDocument: attempt(() => window.parent.document.title),
        storage: attempt(() => window.localStorage.length),
        cookie: attempt(() => document.cookie),
        bridge: Object.keys(Object(bridge)).join(' '),
        frozen: Object.isFrozen(bridge),
      };
    });
    expect(reach).toEqual({
      origin: 'null',
      parentDocument: 'blocked',
      storage: 'blocked',
      cookie: 'blocked',
      bridge: 'state call setState',
      frozen: true,
    });
  });

  test('UIC-MINI-APP-2.3 UIC-MINI-APP-3.3 UIC-MINI-APP-4.1 saves the chart state, restores it on restart and sizes the frame', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="chart"]');
    const root = demo.locator('.ui-mini-app');
    await expect(root).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Monthly visitors chart"]');
    await expect(app.getByRole('button', { name: 'Last year' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await app.getByRole('button', { name: 'This year' }).click();
    await app.getByRole('slider').fill('80');
    await expect(app.getByText('3 of 12 months above 80.')).toBeVisible();
    await expect(demo.locator('[data-lab-output="chart-state"]')).toHaveText(
      '{"year":"current","threshold":80}',
    );

    const frame = demo.locator('iframe');
    await expect(async () => {
      const inner = await frame.evaluate((element) => element.clientHeight);
      const content = await frame
        .contentFrame()
        .locator('html')
        .evaluate((html) => html.getBoundingClientRect().height);
      expect(inner).toBe(Math.ceil(content));
      expect(inner).toBeGreaterThan(200);
    }).toPass();

    await demo.getByRole('button', { name: 'Restart chart' }).click();
    await expect(root).toHaveAttribute('data-status', 'ready');
    await expect(app.getByRole('button', { name: 'This year' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(app.getByRole('slider')).toHaveValue('80');
    await lab.expectAccessible('[data-lab-demo="chart"]');
  });

  test('UIC-MINI-APP-4.2 moves focus through the mini-app’s controls with Tab', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="calculator"]');
    await expect(demo.locator('.ui-mini-app')).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Loan payment calculator"]');
    await app.getByLabel('Amount').focus();
    await page.keyboard.press('Tab');
    await expect(app.getByLabel('Yearly rate (%)')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(app.getByLabel('Years')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(app.getByRole('button', { name: 'Calculate' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(demo.locator('[data-lab-output="calls"]')).toHaveText('2');
  });

  test('UIC-MINI-APP-1.4 UIC-MINI-APP-3.1 UIC-MINI-APP-3.2 shows each outcome on its own instance', async ({
    page,
  }) => {
    const ready = matrixCell(page, 'outcome=ready');
    await expect(ready.locator('.ui-mini-app')).toHaveAttribute('data-status', 'ready');
    await expect(ready.locator('iframe')).toBeVisible();
    await expect(ready.locator('[data-lab-output="error"]')).toHaveText('No error');

    const failed = matrixCell(page, 'outcome=script error');
    await expect(failed.locator('.ui-mini-app')).toHaveAttribute('data-error', 'script');
    await expect(failed.locator('iframe')).toBeHidden();
    await expect(failed.locator('.ui-mini-app').getByRole('status')).toHaveText(
      'Sample: script error could not run.',
    );
    await expect(failed.locator('[data-lab-output="error"]')).toHaveText(
      'script: The rate table is missing.',
    );

    const late = matrixCell(page, 'outcome=timeout');
    await expect(late.locator('.ui-mini-app')).toHaveAttribute('data-error', 'timeout');
    await expect(late.locator('.ui-mini-app').getByRole('status')).toHaveText(
      'Sample: timeout could not run.',
    );

    const wandered = matrixCell(page, 'outcome=navigation');
    await expect(wandered.locator('.ui-mini-app')).toHaveAttribute('data-error', 'navigation');
    await expect(wandered.locator('iframe')).toHaveCount(0);
    await expect(wandered.locator('[data-lab-output="error"]')).toHaveText(
      'navigation: The mini-app frame loaded another document.',
    );
  });

  test('UIC-MINI-APP-2.3 UIC-MINI-APP-4.2 probes the engineering chart from its sliders', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="bode"]');
    await expect(demo.locator('.ui-mini-app')).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Low-pass filter Bode plot"]');
    await expect(app.locator('#readout')).toHaveText('At 1.00 kHz: -3.0 dB, -90.0°.');
    await expect(app.locator('#peak')).toHaveText(
      'No resonance peak: the filter is damped enough not to ring.',
    );
    await app.getByLabel('Damping ratio ζ').fill('0.2');
    await expect(app.locator('#peak')).toHaveText('Resonance peak: +8.1 dB at 959 Hz.');
    await app.getByLabel('Probe frequency').focus();
    await page.keyboard.press('End');
    await expect(app.locator('#readout')).toContainText('At 100 kHz:');
    await expect(demo.locator('[data-lab-output="state"]')).toHaveText(
      '{"cutoff":3,"damping":0.2,"probe":5}',
    );
    await lab.expectAccessible('[data-lab-demo="bode"]');
  });

  test('UIC-MINI-APP-2.3 plots and tabulates the physics calculator as its inputs change', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="projectile"]');
    await expect(demo.locator('.ui-mini-app')).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Projectile calculator"]');
    const range = app.getByRole('row', { name: /^Range/ });
    await expect(range.getByRole('cell').first()).toHaveText('93.2 m');
    const withDrag = Number.parseFloat((await range.getByRole('cell').nth(1).textContent()) ?? '');
    expect(withDrag).toBeLessThan(93.2);
    await expect(
      app
        .getByRole('row', { name: /^Peak height/ })
        .getByRole('cell')
        .first(),
    ).toHaveText('24.4 m');
    await expect(app.locator('#plot path')).toHaveCount(2);
    await app.getByLabel('World').selectOption('moon');
    await expect(range.getByRole('cell').first()).toHaveText('557.1 m');
    await expect(range.getByRole('cell').nth(1)).toHaveText('557.1 m');
    await expect(demo.locator('[data-lab-output="state"]')).toHaveText(
      '{"speed":30,"angle":45,"height":1.5,"mass":0.43,"diameter":22,"world":"moon"}',
    );
    await lab.expectAccessible('[data-lab-demo="projectile"]');
  });

  test('UIC-MINI-APP-4.1 gives a mini-app below the fold its height before the reader scrolls to it', async ({
    page,
  }) => {
    const root = page.locator('[data-lab-demo="projectile"] .ui-mini-app');
    const frame = root.locator('iframe');
    await expect(root).toHaveAttribute('data-status', 'ready');
    await expect(frame).not.toBeInViewport();
    await expect(async () => {
      const inner = await frame.evaluate((element) => element.clientHeight);
      const content = await frame
        .contentFrame()
        .locator('html')
        .evaluate((html) => html.getBoundingClientRect().height);
      expect(content).toBeGreaterThan(200);
      expect(Math.abs(inner - content)).toBeLessThan(1.5);
    }).toPass({ timeout: 5000 });
    await expect(frame).not.toBeInViewport();
  });

  test('UIC-MINI-APP-4.1 sizes every ready frame to its content without a scrollbar', async ({
    page,
  }) => {
    const frames = page.locator('.ui-mini-app[data-status="ready"] iframe');
    await expect(page.locator('.ui-mini-app[data-status="loading"]')).toHaveCount(0);
    // The navigation sample is ready until its reload, so wait for it to fail first.
    await expect(matrixCell(page, 'outcome=navigation').locator('.ui-mini-app')).toHaveAttribute(
      'data-error',
      'navigation',
    );
    const count = await frames.count();
    expect(count).toBe(8);
    for (let index = 0; index < count; index += 1) {
      const frame = frames.nth(index);
      // Browsers pause rendering in frames of another origin while they are off screen.
      await frame.scrollIntoViewIfNeeded();
      await expect(async () => {
        const overflow = await frame
          .contentFrame()
          .locator('html')
          .evaluate((html) => html.scrollHeight - html.clientHeight);
        expect(overflow).toBe(0);
      }).toPass();
    }
  });

  test('UIC-MINI-APP-4.1 scrolls a mini-app only once the host caps its frame', async ({
    page,
  }) => {
    const root = page.locator('[data-lab-demo="bode"] .ui-mini-app');
    await expect(root).toHaveAttribute('data-status', 'ready');
    await root.scrollIntoViewIfNeeded();
    const document = root.locator('iframe').contentFrame().locator('html');
    const overflow = () => document.evaluate((html) => getComputedStyle(html).overflowY);
    await expect.poll(overflow).toBe('hidden');
    await root.evaluate((element) => {
      const frame = element.querySelector('iframe');
      if (frame) frame.style.maxHeight = '200px';
    });
    await expect.poll(overflow).toBe('auto');
    await expect
      .poll(() => document.evaluate((html) => html.scrollHeight > html.clientHeight))
      .toBe(true);
  });

  test('UIC-MINI-APP-3.2 starts over instead of failing when the host moves its frame', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="moved"]');
    const root = demo.locator('.ui-mini-app');
    await expect(root).toHaveAttribute('data-status', 'ready');
    await expect(demo.locator('[data-lab-output="starts"]')).toHaveText('1');
    await demo.getByRole('button', { name: 'Swap order' }).click();
    await expect(demo.locator('[data-lab-output="starts"]')).toHaveText('2');
    await expect(root).toHaveAttribute('data-status', 'ready');
    await expect(demo.locator('[data-lab-output="errors"]')).toHaveText('none');
    // The mini-app runs again after its restart.
    const app = page.frameLocator('iframe[title="Moved tally"]');
    await app.getByRole('button', { name: 'Add one' }).click();
    await expect(app.locator('#count')).toHaveText('1');
  });

  test('UIC-MINI-APP-3.2 UIC-MINI-APP-4.1 lets a capped mini-app scroll again after its frame moved', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="moved"]');
    const root = demo.locator('.ui-mini-app');
    await expect(root).toHaveAttribute('data-status', 'ready');
    await root.scrollIntoViewIfNeeded();
    await root.evaluate((element) => {
      const frame = element.querySelector('iframe');
      if (frame) frame.style.maxHeight = '24px';
    });
    const document = root.locator('iframe').contentFrame().locator('html');
    const overflow = () => document.evaluate((html) => getComputedStyle(html).overflowY);
    await expect.poll(overflow).toBe('auto');
    await demo.getByRole('button', { name: 'Swap order' }).click();
    await expect(demo.locator('[data-lab-output="starts"]')).toHaveText('2');
    await expect(root).toHaveAttribute('data-status', 'ready');
    // The reloaded document starts unable to scroll and is told again that it may.
    await expect.poll(overflow).toBe('auto');
  });
});

// The lab's other frames would inherit the policy too, if they were still loading.
bareTest(
  'UIC-MINI-APP-1.5 runs with the nonce of a page that refuses other inline code',
  async ({ page, lab }) => {
    await lab.open('mini-app', { section: 'Strict page policy' });
    const demo = page.locator('[data-lab-demo="strict-policy"]');
    const root = demo.locator('.ui-mini-app');
    await expect(root).toHaveAttribute('data-status', 'ready');
    // From here on the page holds a strict policy, which every frame it makes inherits.
    await page.evaluate(() => {
      const policy = document.createElement('meta');
      policy.httpEquiv = 'Content-Security-Policy';
      policy.content = "script-src 'self' 'nonce-lab-nonce'; style-src 'self' 'nonce-lab-nonce'";
      document.head.append(policy);
    });
    await demo.getByRole('button', { name: 'Restart tally' }).click();
    await expect(root).toHaveAttribute('data-status', 'ready');
    const app = page.frameLocator('iframe[title="Tally with a nonce"]');
    await app.getByRole('button', { name: 'Add one' }).click();
    await expect(app.locator('#count')).toHaveText('1');
    // The page does refuse inline code without the nonce.
    const refused = await app.locator('body').evaluate((body) => {
      const script = document.createElement('script');
      script.textContent = "document.body.dataset.ran = 'yes'";
      return new Promise<string>((resolve) => {
        document.addEventListener('securitypolicyviolation', (event) =>
          resolve(event.effectiveDirective),
        );
        body.append(script);
      });
    });
    expect(refused).toBe('script-src-elem');
    await expect.poll(() => lab.errors.length).toBe(1);
    expect(lab.errors.splice(0)).toEqual([
      expect.stringContaining('Executing inline script violates'),
    ]);
  },
);
