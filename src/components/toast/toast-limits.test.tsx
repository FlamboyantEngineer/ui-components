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

});
