import type { JSHandle, Page } from '@playwright/test';

/**
 * Gives every later drop a file entry per file. A drop from the system carries them; a scripted
 * transfer has none.
 */
export async function giveDropsEntries(page: Page): Promise<void> {
  await page.evaluate(() => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- Playwright serializes this callback into the page, so its helpers live inside it
    DataTransferItem.prototype.webkitGetAsEntry = function entry() {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a fake entry with only the fields the upload reads (isFile, isDirectory, name, file, createReader)
      return { isFile: this.kind === 'file', isDirectory: false } as FileSystemEntry;
    };
  });
}

/** A transfer of one small file per name and media type, for `dragenter` and `drop` events. */
export function transferOf(
  page: Page,
  files: ReadonlyArray<readonly [name: string, type: string]>,
): Promise<JSHandle<DataTransfer>> {
  return page.evaluateHandle((entries) => {
    const transfer = new DataTransfer();
    for (const [name, type] of entries) transfer.items.add(new File(['x'], name, { type }));
    return transfer;
  }, files);
}
