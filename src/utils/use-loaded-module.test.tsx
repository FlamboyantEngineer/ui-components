import { act, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { createModuleLoader, type ModuleLoader, useLoadedModule } from './use-loaded-module.js';

function Part({ loader, isWanted = true }: { loader: ModuleLoader<string>; isWanted?: boolean }) {
  const { module, hasFailed, load } = useLoadedModule(loader, isWanted);
  if (hasFailed) {
    return (
      <button type="button" onClick={() => void load()}>
        Retry
      </button>
    );
  }
  return <p>{module ?? 'Waiting'}</p>;
}

it('UIC-TIMELINE-3.1 UIC-TABLE-2.8 downloads a part once wanted and tries a failed download again', async () => {
  const user = userEvent.setup();
  const download = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue('Loaded part');
  const loader = createModuleLoader(download);
  const { rerender } = render(<Part loader={loader} isWanted={false} />);
  expect(screen.getByText('Waiting')).toBeInTheDocument();
  expect(download).not.toHaveBeenCalled();
  rerender(<Part loader={loader} />);
  await user.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Loaded part')).toBeInTheDocument();
  expect(download).toHaveBeenCalledTimes(2);
});

it('UIC-TIMELINE-3.1 draws a part that is already downloaded at once, without another download', async () => {
  const download = vi.fn(() => Promise.resolve('Loaded part'));
  const loader = createModuleLoader(download);
  await loader.load();
  render(<Part loader={loader} />);
  expect(screen.getByText('Loaded part')).toBeInTheDocument();
  await act(() => loader.load());
  expect(download).toHaveBeenCalledTimes(1);
});
