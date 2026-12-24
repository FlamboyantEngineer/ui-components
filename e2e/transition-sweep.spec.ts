import { expect, labTest } from './fixtures.js';

const test = labTest('button');

declare global {
  interface Window {
    /** The screens the test removed, held weakly so the browser may free them. */
    removedScreens?: WeakRef<Element>[];
  }
}

test('UIC-PRIMITIVES-3.2 frees a screen that left while its button changed color', async ({
  page,
}) => {
  const session = await page.context().newCDPSession(page);
  // Five screens, each taken away while two properties of its button are changing.
  await page.evaluate(async () => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page evaluates this function alone, so it can use nothing from the module
    const nextFrame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    window.removedScreens = [];
    for (let index = 0; index < 5; index += 1) {
      const screen = document.createElement('section');
      const button = document.createElement('button');
      button.style.transition = 'color 300ms, background-color 300ms';
      screen.append(button);
      document.body.append(screen);
      const running = new Promise((resolve) => {
        button.addEventListener('transitionrun', resolve, { once: true });
      });
      button.getBoundingClientRect();
      await nextFrame();
      await nextFrame();
      button.style.color = 'rgb(1, 2, 3)';
      button.style.backgroundColor = 'rgb(4, 5, 6)';
      await running;
      await nextFrame();
      screen.remove();
      window.removedScreens.push(new WeakRef(screen));
    }
  });
  await expect(async () => {
    await session.send('HeapProfiler.collectGarbage');
    const held = await page.evaluate(
      () => window.removedScreens?.filter((screen) => screen.deref()).length,
    );
    expect(held).toBe(0);
  }).toPass({ timeout: 8000 });
});
