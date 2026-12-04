import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../test/elements.js';
import { ShadowHost, shadowRootOf } from '../../test/shadow-fixtures.js';
import { listenForNativeReset, useNativeReset } from './use-native-reset.js';

function Control({ form, onReset }: { form?: string; onReset: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useNativeReset(ref, onReset);
  return <input ref={ref} form={form} aria-label="Note" />;
}

const settle = () =>
  act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 5);
      }),
  );

function resetForm(id: string, cancel = false) {
  const form = elementOf(document.getElementById(id), 'HTMLFormElement');
  const onReset = (event: Event) => {
    if (cancel) event.preventDefault();
  };
  form.addEventListener('reset', onReset, { once: true });
  act(() => form.reset());
}

describe('useNativeReset', () => {
  it('UIC-FIELD-2.6 resets with the form the control belongs to at each reset', async () => {
    const onReset = vi.fn();
    const view = (form: string) => (
      <>
        <form id="first" />
        <form id="second" />
        <Control form={form} onReset={onReset} />
      </>
    );
    const { rerender } = render(view('first'));
    rerender(view('second'));
    resetForm('first');
    await settle();
    expect(onReset).not.toHaveBeenCalled();
    resetForm('second');
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
    resetForm('second', true);
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-2.6 preserves an accepted reset when another reset in the same turn is cancelled', async () => {
    const onReset = vi.fn();
    render(
      <form id="owner">
        <Control onReset={onReset} />
      </form>,
    );
    resetForm('owner');
    resetForm('owner', true);
    await settle();
    expect(onReset).toHaveBeenCalledOnce();
  });

  it('UIC-FIELD-2.6 keeps the hold for resets dispatched from a start or cancellation handler', async () => {
    const form = document.createElement('form');
    document.body.append(form);
    const held: boolean[] = [];
    const onReset = vi.fn();
    const attempt = () => form.dispatchEvent(new Event('reset', { cancelable: true }));
    // The first two attempts, including one made during capture, are cancelled.
    const cancel = (event: Event) => event.preventDefault();
    form.addEventListener('reset', cancel);
    const onStart = vi.fn().mockImplementationOnce(attempt);
    const stop = listenForNativeReset(form, () => form, {
      setHeld: (value) => held.push(value),
      onStart,
      onCancel: () => {
        form.removeEventListener('reset', cancel);
        attempt();
      },
      onReset,
    });
    try {
      attempt();
      await vi.waitFor(() => expect(onReset).toHaveBeenCalledOnce());
      expect(onStart).toHaveBeenCalledTimes(2);
      expect(held.slice(0, -1)).not.toContain(false);
      expect(held.at(-1)).toBe(false);
    } finally {
      stop?.();
      form.remove();
    }
  });

  it('UIC-FIELD-2.6 drops pending callbacks and releases the hold on cleanup during capture', async () => {
    const form = document.createElement('form');
    document.body.append(form);
    const onReset = vi.fn();
    const held = vi.fn();
    const stop = listenForNativeReset(form, () => form, {
      setHeld: held,
      onStart: () => stop?.(),
      onReset,
    });
    try {
      form.reset();
      await settle();
      expect(held.mock.calls).toEqual([[true], [false]]);
      expect(onReset).not.toHaveBeenCalled();
    } finally {
      stop?.();
      form.remove();
    }
  });

  it('UIC-FIELD-2.6 follows a form replaced under the id the control names', async () => {
    const onReset = vi.fn();
    const view = (key: string) => (
      <>
        <form key={key} id="owner" data-generation={key} />
        <Control form="owner" onReset={onReset} />
      </>
    );
    const { rerender, container } = render(view('a'));
    const replaced = container.querySelector('form');
    rerender(view('b'));
    expect(container.querySelector('form')).not.toBe(replaced);
    resetForm('owner');
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-2.6 leaves a native control whose form names no form out of the form around it', async () => {
    const onReset = vi.fn();
    const nearby = (
      <form id="nearby">
        <Control form="missing-form" onReset={onReset} />
      </form>
    );
    const { rerender } = render(nearby);
    resetForm('nearby');
    await settle();
    expect(onReset).not.toHaveBeenCalled();
    // The named form arriving later owns the control from then on.
    rerender(
      <>
        {nearby}
        <form id="missing-form" />
      </>,
    );
    resetForm('nearby');
    await settle();
    expect(onReset).not.toHaveBeenCalled();
    resetForm('missing-form');
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-2.6 drops a control whose named form is removed', async () => {
    const onReset = vi.fn();
    const view = (hasOwner: boolean) => (
      <>
        <form id="nearby">
          <Control form="owner" onReset={onReset} />
        </form>
        {hasOwner ? <form id="owner" /> : null}
      </>
    );
    const { rerender } = render(view(true));
    rerender(view(false));
    resetForm('nearby');
    await settle();
    expect(onReset).not.toHaveBeenCalled();
  });

  it('UIC-FIELD-2.6 resets an element without a native owner, such as a group root, with the form around it', async () => {
    const onReset = vi.fn();
    function Group() {
      const ref = useRef<HTMLDivElement>(null);
      useNativeReset(ref, onReset);
      return <div ref={ref} role="group" aria-label="Sizes" />;
    }
    render(
      <form id="around">
        <Group />
      </form>,
    );
    resetForm('around');
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-2.6 sees a reset of a form inside a shadow root', async () => {
    const onReset = vi.fn();
    const onCancel = vi.fn();
    function Owned() {
      const ref = useRef<HTMLInputElement>(null);
      useNativeReset(ref, onReset, { onCancel });
      return <input ref={ref} aria-label="Note" />;
    }
    render(
      <ShadowHost name="panel">
        <form>
          <Owned />
        </form>
      </ShadowHost>,
    );
    const form = elementOf(shadowRootOf('panel').querySelector('form'), 'HTMLFormElement');
    form.addEventListener('reset', (event) => event.preventDefault(), { once: true });
    act(() => form.reset());
    await settle();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onReset).not.toHaveBeenCalled();
    act(() => form.reset());
    await settle();
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
