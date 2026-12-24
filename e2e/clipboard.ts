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
