import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type FieldScope, FieldScopeContext } from './field-scope.js';
import { type FieldIssue, type FieldStateOptions, useFieldState } from './field-state.js';

function renderField<T>(options: FieldStateOptions<T>, scope: FieldScope = {}) {
  return renderHook((props: FieldStateOptions<T>) => useFieldState(props), {
    initialProps: options,
    wrapper: ({ children }: { children: ReactNode }) => (
      <FieldScopeContext value={scope}>{children}</FieldScopeContext>
    ),
  });
}

const tooShort: FieldIssue = { severity: 'error', message: 'Too short.', validity: 'tooShort' };
const noDigit: FieldIssue = { severity: 'error', message: 'Add a digit.', validity: 'customError' };
const common: FieldIssue = { severity: 'warning', message: 'A common word.' };

describe('field validation', () => {
  it('UIC-FIELD-3.5 lists every issue, errors first, and shows the first error', () => {
    const { result, rerender } = renderField<string>({
      defaultValue: 'pear',
      validate: () => [common, tooShort, noDigit],
    });
    expect(result.current.validation).toEqual({ status: 'invalid', message: 'Too short.' });
    expect(result.current.issues).toEqual([tooShort, noDigit, common]);
    rerender({ defaultValue: 'pear', validate: () => [common] });
    expect(result.current.validation).toEqual({ status: 'warning', message: 'A common word.' });
    expect(result.current.issues).toEqual([common]);
    rerender({ defaultValue: 'pear', validate: () => null });
    expect(result.current.issues).toEqual([]);
  });

  it('UIC-FIELD-3.5 tags a missing required value as valueMissing', () => {
    const { result } = renderField<string>({ defaultValue: '', isRequired: true });
    expect(result.current.issues).toEqual([
      { severity: 'error', message: 'A value is required.', validity: 'valueMissing' },
    ]);
  });

  it('UIC-FIELD-3.7 shows validation from the start in the immediate mode', () => {
    const { result } = renderField<string>({ defaultValue: '', isRequired: true });
    expect(result.current.validation.status).toBe('invalid');
    expect(result.current.realtimeValidation.status).toBe('invalid');
  });

  it('UIC-FIELD-3.7 waits for an edit in the change mode', () => {
    const { result } = renderField<string>({
      defaultValue: '',
      isRequired: true,
      validationMode: 'change',
    });
    expect(result.current.validation).toEqual({ status: 'valid' });
    expect(result.current.issues).toEqual([]);
    expect(result.current.realtimeValidation.status).toBe('invalid');
    act(() => result.current.setValue('a'));
    act(() => result.current.setValue(''));
    expect(result.current.validation.status).toBe('invalid');
  });

  it('UIC-FIELD-3.7 waits for focus to leave in the blur mode', () => {
    const { result } = renderField<string>({
      defaultValue: '',
      isRequired: true,
      validationMode: 'blur',
    });
    act(() => result.current.setValue('a'));
    act(() => result.current.setValue(''));
    expect(result.current.validation.status).toBe('valid');
    expect(result.current.isTouched).toBe(false);
    act(() => result.current.touch());
    expect(result.current.isTouched).toBe(true);
    expect(result.current.validation.status).toBe('invalid');
  });

  it('UIC-FIELD-3.7 waits for a submit in the submit mode, then follows the value', () => {
    const { result } = renderField<string>(
      { defaultValue: '', isRequired: true },
      {
        validationMode: 'submit',
      },
    );
    act(() => result.current.touch());
    expect(result.current.validation.status).toBe('valid');
    act(() => result.current.revealValidation());
    expect(result.current.validation.status).toBe('invalid');
    act(() => result.current.setValue('Fig'));
    expect(result.current.validation.status).toBe('valid');
    act(() => result.current.setValue(''));
    expect(result.current.validation.status).toBe('invalid');
  });

  it('UIC-FIELD-3.7 lets the field mode win over the form mode', () => {
    const { result } = renderField<string>(
      { defaultValue: '', isRequired: true, validationMode: 'immediate' },
      { validationMode: 'submit' },
    );
    expect(result.current.validation.status).toBe('invalid');
  });

  const unmatched: FieldScope['validationErrors'][] = [undefined, {}, { other: 'Already taken.' }];
  it.each(unmatched)(
    'UIC-FIELD-3.9 mounts a named field once without matching server errors (%o)',
    (validationErrors) => {
      const rendered = vi.fn();
      function NamedField() {
        const { value } = useFieldState({ name: 'city', defaultValue: 'Oslo' });
        rendered();
        return <span>{value}</span>;
      }
      expect(
        renderToString(
          <FieldScopeContext value={{ validationErrors }}>
            <NamedField />
          </FieldScopeContext>,
        ),
      ).toBe('<span>Oslo</span>');
      expect(rendered).toHaveBeenCalledTimes(1);
    },
  );

  it('UIC-FIELD-3.9 forgets cleared endpoint errors when the map is removed and reattached', () => {
    const errors = { start: 'Too early.', end: 'Too late.' };
    let scope: FieldScope = { validationErrors: errors };
    const { result, rerender } = renderHook(
      () =>
        useFieldState({
          defaultValue: { start: 1, end: 3 },
          errorSources: [
            { name: 'start', select: (range) => range.start },
            { name: 'end', select: (range) => range.end },
          ],
        }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <FieldScopeContext value={scope}>{children}</FieldScopeContext>
        ),
      },
    );
    act(() => result.current.setValue({ start: 2, end: 3 }));
    expect(result.current.validation.message).toBe('Too late.');
    scope = {};
    rerender();
    expect(result.current.issues).toEqual([]);
    scope = { validationErrors: errors };
    rerender();
    expect(result.current.issues.map((issue) => issue.message)).toEqual([
      'Too early.',
      'Too late.',
    ]);
  });

  it('UIC-FIELD-3.9 shows external errors for its name until the value changes', () => {
    const errors = { email: ['Already taken.', 'Use a work address.'], other: 'Elsewhere.' };
    const scope: FieldScope = { validationErrors: errors, validationMode: 'submit' };
    const { result } = renderField<string>(
      { name: 'email', defaultValue: 'ada@example.com' },
      scope,
    );
    expect(result.current.validation).toEqual({ status: 'invalid', message: 'Already taken.' });
    expect(result.current.issues.map((issue) => issue.validity)).toEqual([
      'customError',
      'customError',
    ]);
    act(() => result.current.setValue('ada@example.org'));
    expect(result.current.validation.status).toBe('valid');
    act(() => result.current.setValue('ada@example.com'));
    expect(result.current.validation.status).toBe('valid');
  });

  it('UIC-FIELD-3.9 shows a new errors object again and ignores other names', () => {
    let scope: FieldScope = { validationErrors: { email: 'Taken.' } };
    const { result, rerender } = renderHook(() => useFieldState<string>({ name: 'email' }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <FieldScopeContext value={scope}>{children}</FieldScopeContext>
      ),
    });
    act(() => result.current.setValue('b'));
    expect(result.current.validation.status).toBe('valid');
    scope = { validationErrors: { email: 'Taken.' } };
    rerender();
    expect(result.current.validation.message).toBe('Taken.');
    scope = { validationErrors: { city: 'Unknown.' } };
    rerender();
    expect(result.current.validation.status).toBe('valid');
  });

  it('UIC-FIELD-3.9 keeps each name its own errors when the field is renamed', () => {
    const errors = { first: 'First server error.', second: 'Second server error.' };
    const scope: FieldScope = { validationErrors: errors };
    const { result, rerender } = renderField<string>({ name: 'first', defaultValue: 'a' }, scope);
    expect(result.current.validation.message).toBe('First server error.');
    act(() => result.current.setValue('b'));
    expect(result.current.validation.status).toBe('valid');
    rerender({ name: 'second', defaultValue: 'a' });
    expect(result.current.validation.message).toBe('Second server error.');
    rerender({ name: undefined, defaultValue: 'a' });
    expect(result.current.validation.status).toBe('valid');
    rerender({ name: 'second', defaultValue: 'a' });
    expect(result.current.validation.message).toBe('Second server error.');
    act(() => result.current.setValue('c'));
    expect(result.current.validation.status).toBe('valid');
    rerender({ name: 'first', defaultValue: 'a' });
    expect(result.current.validation.status).toBe('valid');
  });

  it.each([
    ['an empty map', {}],
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a null-prototype or parsed record checks that inherited keys are never read as entries
    ['a null-prototype map', Object.create(null) as Record<string, string>],
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a null-prototype or parsed record checks that inherited keys are never read as entries
    ['a parsed map', JSON.parse('{"other":"Elsewhere."}') as Record<string, string>],
  ])('UIC-FIELD-3.9 reads only own error entries from %s', (_, errors) => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      const { result } = renderField<string>({ name }, { validationErrors: errors });
      expect(result.current.validation.status).toBe('valid');
    }
  });

  it('UIC-FIELD-3.9 shows own entries named like inherited members', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON.parse is the one way to make an own `__proto__` entry; the literal is the record type
    const errors = JSON.parse(
      '{"constructor":"Reserved.","toString":["Taken."],"__proto__":"Odd."}',
    ) as Record<string, string | string[]>;
    for (const [name, message] of [
      ['constructor', 'Reserved.'],
      ['toString', 'Taken.'],
      ['__proto__', 'Odd.'],
    ] as const) {
      const { result } = renderField<string>({ name }, { validationErrors: errors });
      expect(result.current.validation.message).toBe(message);
    }
  });

  it('UIC-FIELD-10.2 disables a field inside a disabled scope', () => {
    const { result } = renderField<string>({ defaultValue: 'Fig' }, { isDisabled: true });
    expect(result.current.isDisabled).toBe(true);
    act(() => result.current.setValue('Kiwi'));
    expect(result.current.value).toBe('Fig');
  });
});
