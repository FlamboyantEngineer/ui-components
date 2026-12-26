import type { Locator } from '@playwright/test';

/** Pastes `text` at the element, as the browser does for a clipboard paste. */
export async function pasteText(target: Locator, text: string): Promise<void> {
  await target.evaluate((node, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
    // Firefox drops a constructed event's clipboard data, so the event carries it as a property.
    Object.defineProperty(event, 'clipboardData', { value: data });
    node.dispatchEvent(event);
  }, text);
}

/** Pastes a PNG file at the element. */
export async function pasteFile(target: Locator, name: string, bytes: Buffer): Promise<void> {
  await target.evaluate(
    (node, file) => {
      const data = new DataTransfer();
      data.items.add(new File([new Uint8Array(file.bytes)], file.name, { type: 'image/png' }));
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      // Firefox drops a constructed event's clipboard data, so the event carries it as a property.
      Object.defineProperty(event, 'clipboardData', { value: data });
      node.dispatchEvent(event);
    },
    { name, bytes: [...bytes] },
  );
}
