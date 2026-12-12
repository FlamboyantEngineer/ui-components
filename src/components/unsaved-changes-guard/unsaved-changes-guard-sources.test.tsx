import { act, render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import {
  UnsavedChangesGuard,
  type UnsavedChangesGuardState,
  type UnsavedChangesOptions,
  useUnsavedChanges,
  useUnsavedChangesGuard,
} from './unsaved-changes-guard.js';

// The sources of an open question change under it (UIC-UNSAVED-CHANGES-GUARD-2.7).

type Sources = Record<string, UnsavedChangesOptions>;

/**
 * An editor that its own Save or Discard, once finished, leaves clean; an action it is given later
 * stands for newer work, so the editor is dirty again until that action runs.
 */
function Source(props: UnsavedChangesOptions) {
  const [finished, setFinished] = useState<unknown>(null);
  const track = (action: UnsavedChangesOptions['onSave']) =>
    action &&
    (async () => {
      await action();
      setFinished(() => action);
    });
  const isDone = finished !== null && (finished === props.onSave || finished === props.onDiscard);
  useUnsavedChanges({
    ...props,
    isDirty: Boolean(props.isDirty) && !isDone,
    onSave: track(props.onSave),
    onDiscard: track(props.onDiscard),
  });
  return null;
}

/** Sources named by their keys, which the test adds, replaces and removes. */
function LiveSources({
  initial,
  onUpdate,
}: {
  initial: Sources;
  onUpdate: (update: (sources: Sources) => void) => void;
}) {
  const [sources, setSources] = useState(initial);
  onUpdate(setSources);
  return Object.entries(sources).map(([name, options]) => (
    <Source key={name} label={name} {...options} />
  ));
}

function Probe({ onState }: { onState: (state: UnsavedChangesGuardState) => void }) {
  onState(useUnsavedChangesGuard());
  return null;
}

/** Renders `initial` under a guard, inside a nested guard with `isNested`. */
function setup(initial: Sources, { isNested = false } = {}) {
  let guard!: UnsavedChangesGuardState;
  let setSources!: (sources: Sources) => void;
  const live = <LiveSources initial={initial} onUpdate={(update) => (setSources = update)} />;
  const content: ReactNode = isNested ? <UnsavedChangesGuard>{live}</UnsavedChangesGuard> : live;
  render(
    <UnsavedChangesGuard>
      {content}
      <Probe onState={(state) => (guard = state)} />
    </UnsavedChangesGuard>,
  );
  const leave = () => {
    let result!: Promise<boolean>;
    act(() => {
      result = guard.confirmLeave();
    });
    return result;
  };
  const update = (sources: Sources) => {
    act(() => setSources(sources));
  };
  return { leave, update };
}

async function settled<T>(promise: Promise<T>): Promise<T | 'pending'> {
  let value: T | 'pending' = 'pending';
  void promise.then((result) => (value = result));
  await act(async () => {
    await Promise.resolve();
  });
  return value;
}

const actionNames = () =>
  [...document.querySelectorAll('.ui-dialog__actions button')].map((button) => button.textContent);

const listed = () => document.querySelector('.ui-unsaved-changes-guard__list')?.textContent;

describe('UnsavedChangesGuard sources', () => {
  it('UIC-UNSAVED-CHANGES-GUARD-2.7 follows the dirty sources while the question is open', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { leave, update } = setup({ Profile: { isDirty: true, onSave } });
    const result = leave();
    await screen.findByRole('alertdialog');
    expect(actionNames()).toEqual(['Stay', 'Discard', 'Save']);
    update({ Profile: { isDirty: true }, Notes: { isDirty: true, onSave } });
    expect(actionNames()).toEqual(['Stay', 'Discard']);
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      'Your changes are not saved. Leave and discard them?',
    );
    expect(listed()).toBe('ProfileNotes');
    update({ Profile: { isDirty: true, onSave } });
    expect(actionNames()).toEqual(['Stay', 'Discard', 'Save']);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect(result).resolves.toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 lets the reader leave when every source becomes clean under the question', async () => {
    const { leave, update } = setup({ Profile: { isDirty: true, onSave: vi.fn() } });
    const result = leave();
    await screen.findByRole('alertdialog');
    update({ Profile: { isDirty: false } });
    await expect(result).resolves.toBe(true);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 keeps the reader here when a later source loses its save', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const notesSave = vi.fn();
    const sources = {
      Profile: { isDirty: true, onSave: () => first.promise },
      Notes: { isDirty: true, onSave: notesSave },
    } satisfies Sources;
    const { leave, update } = setup(sources);
    const result = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    update({ ...sources, Notes: { isDirty: true } });
    expect(actionNames()).toEqual(['Stay', 'Discard', 'Save']);
    await act(async () => first.resolve());
    expect(await settled(result)).toBe('pending');
    expect(notesSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(actionNames()).toEqual(['Stay', 'Discard']));
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 saves with the current actions of the current sources', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const calls: string[] = [];
    const save = (name: string) => () => void calls.push(name);
    const profile = { isDirty: true, onSave: () => first.promise };
    const { leave, update } = setup({
      Address: { isDirty: false, onSave: save('address') },
      Profile: profile,
      Notes: { isDirty: true, onSave: save('old notes') },
      Draft: { isDirty: true, onSave: save('draft') },
    });
    const result = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    update({
      Address: { isDirty: true, onSave: save('address') },
      Profile: profile,
      Notes: { isDirty: true, onSave: save('new notes') },
      Title: { isDirty: true, onSave: save('title') },
    });
    await act(async () => first.resolve());
    await expect(result).resolves.toBe(true);
    expect(calls).toEqual(['address', 'new notes', 'title']);
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 only discards confirmed sources, using their latest actions', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const calls: string[] = [];
    const discard = (name: string) => () => void calls.push(name);
    const profile = { isDirty: true, onDiscard: () => first.promise };
    const { leave, update } = setup({
      Profile: profile,
      Notes: { isDirty: true, onDiscard: discard('old notes') },
      Draft: { isDirty: true, onDiscard: discard('draft') },
    });
    const result = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    update({
      Profile: profile,
      Notes: { isDirty: true, onDiscard: discard('new notes') },
      Title: { isDirty: true, onDiscard: discard('title') },
    });
    await act(async () => first.resolve());
    expect(await settled(result)).toBe('pending');
    expect(calls).toEqual(['new notes']);
    expect(listed()).toBe('Title');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await expect(result).resolves.toBe(true);
    expect(calls).toEqual(['new notes', 'title']);
  });

  it.each([false, true])(
    'UIC-UNSAVED-CHANGES-GUARD-2.7 UIC-UNSAVED-CHANGES-GUARD-3.1 asks about newly dirty editors even without a discard callback (nested %s)',
    async (isNested) => {
      const user = userEvent.setup();
      const first = deferred();
      const profile = { isDirty: true, onDiscard: () => first.promise };
      const { leave, update } = setup(
        { Profile: profile, Notes: { isDirty: false } },
        { isNested },
      );
      const result = leave();
      await user.click(await screen.findByRole('button', { name: 'Discard' }));
      update({ Profile: profile, Notes: { isDirty: true } });
      await act(async () => first.resolve());
      expect(await settled(result)).toBe('pending');
      expect(listed()).toBe('Notes');
      await user.click(screen.getByRole('button', { name: 'Discard' }));
      await expect(result).resolves.toBe(true);
    },
  );

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 leaves a new edit of a cleaned registration alone', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const onDiscard = vi.fn();
    const profile = { isDirty: true, onDiscard: () => first.promise };
    const sources = { Profile: profile, Notes: { isDirty: true, onDiscard } };
    const { leave, update } = setup(sources);
    const result = leave();
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    update({ Profile: profile, Notes: { isDirty: false } });
    update(sources);
    await act(async () => first.resolve());
    expect(await settled(result)).toBe('pending');
    expect(onDiscard).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Stay' }));
    await expect(result).resolves.toBe(false);
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 follows the sources again after a failed save', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const { leave, update } = setup({ Profile: { isDirty: true, onSave: () => first.promise } });
    const result = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await act(async () => first.reject(new Error('The server is busy.')));
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is busy.');
    update({ Profile: { isDirty: true } });
    expect(actionNames()).toEqual(['Stay', 'Discard']);
    expect(await settled(result)).toBe('pending');
  });

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 UIC-UNSAVED-CHANGES-GUARD-3.1 keeps the reader here when a nested source loses its save', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const notesSave = vi.fn();
    const sources = {
      Profile: { isDirty: true, onSave: () => first.promise },
      Notes: { isDirty: true, onSave: notesSave },
    } satisfies Sources;
    const { leave, update } = setup(sources, { isNested: true });
    const result = leave();
    await screen.findByRole('alertdialog');
    expect(listed()).toBe('ProfileNotes');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    update({ ...sources, Notes: { isDirty: true } });
    await act(async () => first.resolve());
    expect(await settled(result)).toBe('pending');
    expect(notesSave).not.toHaveBeenCalled();
    await waitFor(() => expect(actionNames()).toEqual(['Stay', 'Discard']));
  });

  it.each([
    ['Save', 'onSave', false],
    ['Discard', 'onDiscard', false],
    ['Save', 'onSave', true],
    ['Discard', 'onDiscard', true],
  ] as const)(
    'UIC-UNSAVED-CHANGES-GUARD-2.7 UIC-UNSAVED-CHANGES-GUARD-3.1 asks again when a source gets newer work while its own %s runs (%s, nested %s)',
    async (choice, action, isNested) => {
      const user = userEvent.setup();
      const first = deferred();
      const calls: string[] = [];
      const { leave, update } = setup(
        { Profile: { isDirty: true, [action]: () => first.promise } },
        { isNested },
      );
      const result = leave();
      await screen.findByRole('alertdialog');
      await user.click(screen.getByRole('button', { name: choice }));
      // Revision 2 arrives from elsewhere while revision 1 is being handled.
      update({ Profile: { isDirty: true, [action]: () => void calls.push('revision 2') } });
      await act(async () => first.resolve());
      expect(await settled(result)).toBe('pending');
      expect(screen.getByRole('alertdialog')).toBeVisible();
      expect(listed()).toBe('Profile');
      expect(calls).toEqual([]);
      await user.click(screen.getByRole('button', { name: choice }));
      await expect(result).resolves.toBe(true);
      expect(calls).toEqual(['revision 2']);
    },
  );

  it('UIC-UNSAVED-CHANGES-GUARD-2.7 leaves when an action covers the work, however often the source rerenders', async () => {
    const user = userEvent.setup();
    const first = deferred();
    const onSave = () => first.promise;
    const { leave, update } = setup({ Profile: { isDirty: true, onSave } });
    const result = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    // The same work rendered again: the source's options change identity, not its action.
    update({ Profile: { isDirty: true, onSave } });
    update({ Profile: { isDirty: true, onSave } });
    await act(async () => first.resolve());
    await expect(result).resolves.toBe(true);
  });

  it.each([
    ['becomes clean', { Profile: { isDirty: false } }],
    ['unmounts', {}],
  ])(
    'UIC-UNSAVED-CHANGES-GUARD-2.6 UIC-UNSAVED-CHANGES-GUARD-2.7 answers the open question yes when the source %s, and a later leave too',
    async (_, clean: Sources) => {
      const { leave, update } = setup({ Profile: { isDirty: true } });
      const first = leave();
      await screen.findByRole('alertdialog');
      update(clean);
      await expect(first).resolves.toBe(true);
      await expect(leave()).resolves.toBe(true);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    },
  );

  it('UIC-UNSAVED-CHANGES-GUARD-2.6 keeps a late save of a question a clean leave replaced to itself', async () => {
    const user = userEvent.setup();
    const save = deferred();
    const dirty = { Profile: { isDirty: true, onSave: () => save.promise } } satisfies Sources;
    const { leave, update } = setup(dirty);
    const first = leave();
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    update({ Profile: { isDirty: false } });
    await expect(leave()).resolves.toBe(true);
    await expect(first).resolves.toBe(false);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    update(dirty);
    const third = leave();
    await screen.findByRole('alertdialog');
    expect(document.querySelector('.ui-dialog__primary')).not.toHaveAttribute('data-pending');
    expect(await settled(third)).toBe('pending');
    // The late save leaves nothing dirty: nothing is left to lose, so the new question lets the
    // reader leave (UIC-UNSAVED-CHANGES-GUARD-2.7) rather than asking to discard nothing.
    await act(async () => save.resolve());
    await expect(third).resolves.toBe(true);
  });
});
