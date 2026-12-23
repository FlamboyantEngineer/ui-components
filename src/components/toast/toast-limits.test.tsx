import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../dialog/dialog.js';
import { createToastQueue, ToastRegion } from './toast.js';

const titles = () => screen.queryAllByRole('alertdialog').map((toast) => toast.textContent);

describe('ToastQueue limits and failures', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([undefined, 4])(
    'UIC-TOAST-1.1 drops the oldest passing toasts beyond 20 and calls their onClose, showing at most %s',
    (maxVisibleToasts) => {
      const queue = createToastQueue({ maxVisibleToasts });
      const closed: number[] = [];
      render(<ToastRegion queue={queue} />);
      act(() => {
        queue.add({ title: 'Kept' }, { timeout: 0 });
        queue.add({ title: 'Undo me', action: { label: 'Undo', onPress: () => {} } });
        queue.add({ title: 'Working', isPending: true });
        for (let i = 1; i <= 25; i += 1) {
          queue.add({ title: `Build ${i} finished` }, { onClose: () => closed.push(i) });
        }
      });
      expect(closed).toEqual([1, 2, 3, 4, 5]);
      expect(titles()).toHaveLength(maxVisibleToasts ?? 23);
      expect(titles()[0]).toContain('Build 25 finished');
      if (maxVisibleToasts === undefined) {
        expect(titles().slice(-4)).toEqual(['Build 6 finished', 'Working', 'Undo meUndo', 'Kept']);
      }
    },
  );

  it('UIC-TOAST-1.1 keeps the outcome of a long task until 20 newer passing messages came', async () => {
    const queue = createToastQueue();
    render(<ToastRegion queue={queue} />);
    let fail: ((cause: Error) => void) | undefined;
    const work = new Promise<void>((_resolve, reject) => {
      fail = reject;
    });
    const addSaved = (first: number, last: number) =>
      act(() => {
        for (let i = first; i <= last; i += 1) queue.add({ title: `Saved ${i}` });
      });
    act(() => {
      queue.promise(work, {
        pending: { title: 'Uploading' },
        success: { title: 'Uploaded' },
        error: { title: 'Upload failed' },
      });
    });
    addSaved(1, 20);
    act(() => fail?.(new Error('Offline')));
    expect(await screen.findByText('Upload failed')).toBeInTheDocument();
    expect(titles()).toHaveLength(20);
    expect(titles().slice(-2)).toEqual(['Saved 2', 'Upload failed']);
    addSaved(21, 39);
    expect(titles().slice(-2)).toEqual(['Saved 21', 'Upload failed']);
    addSaved(40, 40);
    expect(titles().at(-1)).toBe('Saved 21');
  });

  it('UIC-TOAST-1.6 settles to the error content when the success function throws', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    const queue = createToastQueue({ defaultTimeout: 0 });
    render(<ToastRegion queue={queue} />);
    const cause = new Error('No name in the answer');
    act(() => {
      queue.promise(Promise.resolve(1), {
        pending: { title: 'Saving' },
        success: () => {
          throw cause;
        },
        error: { title: 'Not saved' },
      });
    });
    expect(await screen.findByRole('alertdialog', { name: 'Not saved' })).toBeInTheDocument();
    expect(report).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it('UIC-TOAST-1.6 closes the toast when its error function throws', async () => {
    const report = vi.fn();
    vi.stubGlobal('reportError', report);
    const queue = createToastQueue();
    render(<ToastRegion queue={queue} />);
    const cause = new Error('No message');
    act(() => {
      queue.promise(Promise.reject(new Error('Offline')), {
        pending: { title: 'Saving' },
        success: { title: 'Saved' },
        error: () => {
          throw cause;
        },
      });
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(report).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it('UIC-TOAST-2.2 announces a polite toast while a modal dialog hides the page', () => {
    const queue = createToastQueue({ defaultTimeout: 0 });
    const page = (isOpen: boolean) => (
      <>
        <main>
          <h1>Page</h1>
          <ToastRegion queue={queue} />
        </main>
        <Dialog title="Edit" isOpen={isOpen} />
      </>
    );
    const { rerender } = render(page(false));
    rerender(page(true));
    expect(screen.queryByRole('heading', { name: 'Page' })).not.toBeInTheDocument();
    act(() => {
      queue.add({ title: 'Saved' });
    });
    // Two statuses hold it: the announcer on the page before the toast, and the toast itself.
    const statuses = screen.getAllByRole('status').map((status) => status.textContent);
    expect(statuses).toEqual(['Saved', 'Saved']);
  });
});
