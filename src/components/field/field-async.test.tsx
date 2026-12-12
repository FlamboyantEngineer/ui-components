import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '../../../test/deferred.js';
import { type FieldIssues, type FieldStateOptions, useFieldState } from './field-state.js';

function renderField(options: FieldStateOptions<string>) {
  return renderHook((props: FieldStateOptions<string>) => useFieldState(props), {
    initialProps: options,
  });
}

/** A check that answers after 100 ms: `taken` is taken. */
function createCheck() {
  return vi.fn(
    (value: string, signal: AbortSignal) =>
      new Promise<FieldIssues>((resolve) => {
        const timer = setTimeout(
          () => resolve(value === 'taken' ? { severity: 'error', message: 'Taken.' } : null),
          100,
        );
        signal.addEventListener('abort', () => clearTimeout(timer));
      }),
  );
}

describe('asynchronous validation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('UIC-FIELD-3.8 waits for the value to settle, is pending meanwhile and reports the result', async () => {
    const validateAsync = createCheck();
    const { result } = renderField({
      defaultValue: 'free',
      validateAsync,
      validationDebounce: 300,
    });
    expect(result.current.validation).toEqual({ status: 'pending', message: 'Validating' });
    expect(result.current.realtimeValidation.status).toBe('pending');
    act(() => result.current.setValue('take'));
    act(() => result.current.setValue('taken'));
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(validateAsync).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(validateAsync).toHaveBeenCalledTimes(1);
    expect(validateAsync).toHaveBeenLastCalledWith('taken', expect.any(AbortSignal));
    expect(result.current.validation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.validation).toEqual({ status: 'invalid', message: 'Taken.' });
  });

  it('UIC-FIELD-3.8 aborts a check the value moved on from', async () => {
    const validateAsync = createCheck();
    const { result } = renderField({ defaultValue: 'taken', validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(50));
    const [, signal] = validateAsync.mock.calls[0] ?? [];
    act(() => result.current.setValue('free'));
    expect(signal?.aborted).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(result.current.validation.status).toBe('valid');
  });

  it('UIC-FIELD-3.8 skips the check while the value already has an error', async () => {
    const validateAsync = createCheck();
    const { result } = renderField({ defaultValue: '', isRequired: true, validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(validateAsync).not.toHaveBeenCalled();
    expect(result.current.validation.message).toBe('A value is required.');
  });

  it('UIC-FIELD-3.8 blocks on rejection and retries the same value once', async () => {
    const validateAsync = vi
      .fn(() => Promise.resolve(null))
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderField({ defaultValue: 'free', validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(result.current.validation).toEqual({
      status: 'invalid',
      message: 'This value could not be checked.',
    });
    expect(result.current.issues[0]?.validity).toBe('customError');
    const retry = result.current.retryValidation;
    act(() => retry?.());
    expect(result.current.validation.status).toBe('pending');
    expect(result.current.retryValidation).toBeUndefined();
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(validateAsync).toHaveBeenCalledTimes(2);
    expect(validateAsync).toHaveBeenLastCalledWith('free', expect.any(AbortSignal));
    act(() => retry?.());
    expect(result.current.validation.status).toBe('valid');
  });

  it('UIC-FIELD-3.7 UIC-FIELD-3.8 reveals only an outage before a deliberate check', async () => {
    const validateAsync = vi
      .fn(() => Promise.resolve({ severity: 'error' as const, message: 'Taken.' }))
      .mockRejectedValueOnce(new Error('offline'));
    const { result } = renderField({
      defaultValue: 'Ada',
      validateAsync,
      validationMode: 'submit',
      validate: () => ({ severity: 'warning', message: 'Short handle.' }),
    });
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(result.current.issues.map((issue) => issue.message)).toEqual([
      'This value could not be checked.',
    ]);
    act(() => result.current.retryValidation?.());
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(result.current.issues).toEqual([]);
    expect(result.current.retryValidation).toBeUndefined();
    expect(result.current.realtimeValidation.message).toBe('Taken.');
    act(() => result.current.revealValidation());
    expect(result.current.validation.message).toBe('Taken.');
  });

  it('UIC-FIELD-3.8 ignores a superseded rejection', async () => {
    const wait = deferred<null>();
    const validateAsync = vi.fn(() => Promise.resolve(null)).mockReturnValueOnce(wait.promise);
    const { result } = renderField({ defaultValue: 'old', validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(10));
    act(() => result.current.setValue('new'));
    await act(() => vi.advanceTimersByTimeAsync(10));
    await act(async () => wait.reject(new Error('offline')));
    expect(result.current.retryValidation).toBeUndefined();
    expect(result.current.validation.status).toBe('valid');
  });

  it('UIC-FIELD-3.8 settles a check that throws before returning its promise, and checks the next value', async () => {
    const validateAsync = vi.fn((value: string): Promise<FieldIssues> => {
      if (value.includes(' ')) throw new Error('Invalid endpoint');
      return Promise.resolve(value === 'taken' ? { severity: 'error', message: 'Taken.' } : null);
    });
    const { result, unmount } = renderField({
      defaultValue: 'a user',
      validateAsync,
      validationDebounce: 100,
    });
    act(() => result.current.setValue('the user'));
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(validateAsync).toHaveBeenCalledTimes(1);
    expect(validateAsync).toHaveBeenLastCalledWith('the user', expect.any(AbortSignal));
    expect(result.current.validation.status).toBe('invalid');
    expect(result.current.realtimeValidation.status).toBe('invalid');
    act(() => result.current.setValue('taken'));
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.validation).toEqual({ status: 'invalid', message: 'Taken.' });
    act(() => result.current.setValue('one more'));
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(validateAsync).toHaveBeenCalledTimes(2);
  });

  it('UIC-FIELD-3.8 stays pending when the value returns to one checked before', async () => {
    const validateAsync = createCheck();
    const { result } = renderField({ defaultValue: 'free', validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.validation.status).toBe('valid');
    act(() => result.current.setValue('taken'));
    expect(result.current.realtimeValidation.status).toBe('pending');
    act(() => result.current.setValue('free'));
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(99));
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.realtimeValidation.status).toBe('valid');
    expect(validateAsync).toHaveBeenCalledTimes(2);
  });

  it('UIC-FIELD-3.8 checks the unchanged value again with a replacement validator', async () => {
    const first = createCheck();
    const { result, rerender } = renderField({ defaultValue: 'free', validateAsync: first });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.realtimeValidation.status).toBe('valid');
    const stricter = vi.fn(() =>
      Promise.resolve<FieldIssues>({ severity: 'error', message: 'Reserved.' }),
    );
    rerender({ defaultValue: 'free', validateAsync: stricter });
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(stricter).toHaveBeenCalledWith('free', expect.any(AbortSignal));
    expect(result.current.realtimeValidation).toEqual({ status: 'invalid', message: 'Reserved.' });
    rerender({ defaultValue: 'free', validateAsync: stricter });
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(stricter).toHaveBeenCalledTimes(1);
  });

  it('UIC-FIELD-3.8 checks again once a skipped check is enabled, ignoring a superseded result', async () => {
    const validateAsync = createCheck();
    const { result } = renderField({ defaultValue: 'free', isRequired: true, validateAsync });
    await act(() => vi.advanceTimersByTimeAsync(50));
    act(() => result.current.setValue(''));
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(result.current.realtimeValidation.message).toBe('A value is required.');
    act(() => result.current.setValue('free'));
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.realtimeValidation.status).toBe('valid');
    expect(validateAsync).toHaveBeenCalledTimes(2);
  });

  it('UIC-FIELD-3.8 keeps a settled result when only the debounce changes', async () => {
    const validateAsync = createCheck();
    const { result, rerender } = renderField({
      defaultValue: 'taken',
      validateAsync,
      validationDebounce: 0,
    });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.realtimeValidation.message).toBe('Taken.');
    rerender({ defaultValue: 'taken', validateAsync, validationDebounce: 50 });
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(validateAsync).toHaveBeenCalledTimes(1);
    expect(result.current.realtimeValidation.message).toBe('Taken.');
  });

  it('UIC-FIELD-3.8 stays pending when the debounce changes before or during a check', async () => {
    const validateAsync = createCheck();
    const { result, rerender } = renderField({
      defaultValue: 'taken',
      validateAsync,
      validationDebounce: 200,
    });
    await act(() => vi.advanceTimersByTimeAsync(100));
    rerender({ defaultValue: 'taken', validateAsync, validationDebounce: 50 });
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(validateAsync).toHaveBeenCalledTimes(1);
    const [, first] = requireCall(validateAsync, 0);
    rerender({ defaultValue: 'taken', validateAsync, validationDebounce: 10 });
    expect(first.aborted).toBe(true);
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(validateAsync).toHaveBeenCalledTimes(2);
    expect(result.current.realtimeValidation.status).toBe('pending');
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(result.current.realtimeValidation.message).toBe('Taken.');
  });
});

function requireCall<A extends unknown[]>(mock: { mock: { calls: A[] } }, index: number): A {
  const call = mock.mock.calls[index];
  if (!call) throw new Error(`no call ${index}`);
  return call;
}
