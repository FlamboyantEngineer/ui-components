import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { NumberField } from './number-field.js';

/** The minus sign, figure dash, en dash, small and full-width hyphen-minus (UIC-NUMBER-FIELD-9.3). */
const dashes = ['\u2212', '\u2012', '\u2013', '\ufe63', '\uff0d'];

function setup(element: ReactElement, locale = 'en-US') {
  const user = userEvent.setup();
  render(<UiProvider locale={locale}>{element}</UiProvider>);
  return { user, input: screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' }) };
}

describe('NumberField typed digits', () => {
  it.each([
    ['ar-SA-u-nu-latn', '٢٥', '25'],
    ['fa-IR-u-nu-latn', '۲۵', '25'],
    ['hi-IN-u-nu-deva', '25.5', '२५.५'],
    ['th-TH-u-nu-thai', '25', '๒๕'],
  ])(
    'UIC-NUMBER-FIELD-1.2 reads the digits of another script in %s',
    async (locale, text, shown) => {
      const onCommit = vi.fn();
      const { user, input } = setup(<NumberField label="Amount" onCommit={onCommit} />, locale);
      await user.type(input, text);
      expect(input).toHaveValue(shown);
      await user.keyboard('{Enter}');
      expect(onCommit.mock.calls).toEqual([[text.length > 2 ? 25.5 : 25]]);
    },
  );
});

describe('NumberField typed minus', () => {
  it.each(dashes)('UIC-NUMBER-FIELD-1.2 reads a typed %s as the minus', async (dash) => {
    const onCommit = vi.fn();
    const { user, input } = setup(<NumberField label="Amount" onCommit={onCommit} />);
    await user.type(input, `${dash}5`);
    expect(input).toHaveValue('-5');
    expect(input.selectionStart).toBe(2);
    await user.keyboard('{Enter}');
    expect(onCommit.mock.calls).toEqual([[-5]]);
  });

  it.each(['Enter', 'Tab', 'blur'])(
    'UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-2.1 commits a typed –5 on %s',
    async (ending) => {
      const onChange = vi.fn();
      const { user, input } = setup(
        <NumberField label="Amount" defaultValue={7} onChange={onChange} />,
      );
      await user.clear(input);
      await user.type(input, '\u20135');
      if (ending === 'blur') await user.click(document.body);
      else await user.keyboard(`{${ending}}`);
      expect(onChange.mock.calls).toEqual([[-5]]);
      expect(input).toHaveValue('-5');
    },
  );

  it.each([
    'sv-SE',
    'nb-NO',
    'fi-FI',
    'de-DE',
    'fr-FR',
    'ja-JP',
    'he-IL',
    'fa-IR',
    'ar-EG',
    'ur-PK',
  ])('UIC-NUMBER-FIELD-1.2 reads every typed dash as the hyphen in %s', async (locale) => {
    const enter = async (sign: string) => {
      const user = userEvent.setup();
      const onCommit = vi.fn();
      const { unmount } = render(
        <UiProvider locale={locale}>
          <NumberField label="Amount" onCommit={onCommit} />
        </UiProvider>,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
      await user.type(input, `${sign}5{Enter}`);
      const shown = input.value;
      unmount();
      return { shown, commits: onCommit.mock.calls };
    };
    const hyphen = await enter('-');
    expect(hyphen.commits).toEqual([[-5]]);
    for (const dash of dashes) expect(await enter(dash)).toEqual(hyphen);
  });

  it('UIC-NUMBER-FIELD-1.2 reads a dash before the digits of the locale', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(<NumberField label="Amount" onCommit={onCommit} />, 'ar-EG');
    await user.type(input, '\u2013١٢.٥{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(-12.5);
  });

  it('UIC-NUMBER-FIELD-1.2 keeps the minus the locale writes as it is typed', async () => {
    const { user, input } = setup(<NumberField label="Amount" />, 'sv-SE');
    await user.type(input, '\u22125');
    expect(input).toHaveValue('\u22125');
  });

  it('UIC-NUMBER-FIELD-1.2 reads a dash in an accounting format that writes no minus', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        formatOptions={{ style: 'currency', currency: 'EUR', currencySign: 'accounting' }}
        onCommit={onCommit}
      />,
      'nb-NO',
    );
    await user.type(input, '\u22125{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(-5);
  });

  it.each([
    [{ style: 'currency', currency: 'EUR' }, -5, '-€5.00'],
    [{ style: 'percent' }, -0.05, '-5%'],
    [{ style: 'unit', unit: 'kilometer' }, -5, '-5 km'],
  ] as const)(
    'UIC-NUMBER-FIELD-1.2 reads a typed –5 in the format %o',
    async (format, value, shown) => {
      const onCommit = vi.fn();
      const { user, input } = setup(
        <NumberField label="Amount" formatOptions={format} onCommit={onCommit} />,
      );
      await user.type(input, '\u20135{Enter}');
      expect(onCommit.mock.calls).toEqual([[value]]);
      expect(input).toHaveValue(shown);
    },
  );

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-3.5 steps from a typed –5 with presets', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField label="Amount" stepValues={[-10, -2, 4]} showStepper onCommit={onCommit} />,
    );
    await user.type(input, '\u20135{ArrowDown}');
    expect(onCommit.mock.calls).toEqual([[-10]]);
  });

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-8.5 reads a dash in both inputs of a range', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <NumberField
        range
        label="Span"
        defaultValue={[0, 10]}
        minValue={-20}
        maxValue={20}
        onCommit={onCommit}
      />,
    );
    const start = screen.getByRole('textbox', { name: 'Minimum Span' });
    const end = screen.getByRole('textbox', { name: 'Maximum Span' });
    await user.clear(start);
    await user.type(start, '\u20138{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith([-8, 10]);
    await user.clear(end);
    await user.type(end, '\uff0d3{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith([-8, -3]);
  });
});

describe('NumberField pasted minus', () => {
  it.each(dashes)('UIC-NUMBER-FIELD-1.2 reads a pasted %s5 as minus five', async (dash) => {
    const onCommit = vi.fn();
    const { user, input } = setup(<NumberField label="Amount" onCommit={onCommit} />);
    await user.click(input);
    await user.paste(`${dash}5`);
    expect(input).toHaveValue('-5');
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[-5]]);
  });

  it('UIC-NUMBER-FIELD-1.2 reads –5 pasted over the whole text and a dash pasted before it', async () => {
    const { user, input } = setup(<NumberField label="Amount" defaultValue={42} />);
    await user.tripleClick(input);
    await user.paste('\u20135');
    expect(input).toHaveValue('-5');
    await user.clear(input);
    await user.type(input, '12');
    input.setSelectionRange(0, 0);
    await user.paste('\u20133');
    expect(input).toHaveValue('-312');
    expect(input.selectionStart).toBe(2);
  });

  it('UIC-NUMBER-FIELD-1.2 reads a percent pasted with a dash and no leading zero', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField label="Amount" formatOptions={{ style: 'percent' }} onCommit={onCommit} />,
    );
    await user.click(input);
    await user.paste('\u2013.5');
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[-0.005]]);
  });

  it('UIC-NUMBER-FIELD-1.2 reads a dot pasted over the whole text in French', async () => {
    const { user, input } = setup(<NumberField label="Amount" defaultValue={4} />, 'fr-FR');
    await user.tripleClick(input);
    await user.paste('\u20130.25');
    expect(input).toHaveValue('-0,25');
  });
});

describe('NumberField dash that is no sign', () => {
  it.each(['-', ...dashes])(
    'UIC-NUMBER-FIELD-1.2 refuses %s after the digits and as a second sign',
    async (dash) => {
      const { user, input } = setup(<NumberField label="Amount" />);
      await user.type(input, `5${dash}7`);
      expect(input).toHaveValue('57');
      await user.clear(input);
      await user.type(input, `-${dash}7`);
      expect(input).toHaveValue('-7');
    },
  );

  it.each(['-', ...dashes])(
    'UIC-NUMBER-FIELD-1.2 keeps the value when 5%s7 is pasted',
    async (dash) => {
      const onChange = vi.fn();
      const { user, input } = setup(
        <NumberField label="Amount" defaultValue={42} onChange={onChange} />,
      );
      await user.tripleClick(input);
      await user.paste(`5${dash}7`);
      await user.tab();
      expect(input).toHaveValue('42');
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  it.each(['-', ...dashes])(
    'UIC-NUMBER-FIELD-1.2 refuses %s in a field without negative numbers',
    async (dash) => {
      const onCommit = vi.fn();
      const { user, input } = setup(
        <NumberField label="Amount" minValue={0} onCommit={onCommit} />,
      );
      await user.type(input, `${dash}5`);
      expect(input).toHaveValue('5');
      await user.keyboard('{Enter}');
      expect(onCommit.mock.calls).toEqual([[5]]);
    },
  );
});

describe('NumberField shown text', () => {
  it('UIC-NUMBER-FIELD-1.2 keeps the dot of a unit when the reader passes through', async () => {
    const onChange = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={5}
        formatOptions={{ style: 'unit', unit: 'hour' }}
        onChange={onChange}
      />,
      'pl-PL',
    );
    const shown = input.value;
    expect(shown).toMatch(/\.$/);
    await user.click(input);
    await user.keyboard('{Home}{ArrowRight}{Enter}');
    await user.tab();
    expect(input).toHaveValue(shown);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('NumberField minus from an input method or the browser', () => {
  it('UIC-NUMBER-FIELD-1.2 leaves a composed full-width minus alone until the composition ends', () => {
    const onChange = vi.fn();
    render(<NumberField label="Amount" defaultValue={3} onChange={onChange} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
    /* eslint-disable testing-library/prefer-user-event -- user-event sends no composition events */
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: '\uff0d5' }, isComposing: true });
    expect(input).toHaveValue('\uff0d5');
    // The Enter that confirms a candidate and a Tab in the composition are the input method's.
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Tab', isComposing: true });
    expect(input).toHaveValue('\uff0d5');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    /* eslint-enable testing-library/prefer-user-event */
    expect(input).toHaveValue('-5');
  });

  it('UIC-NUMBER-FIELD-1.2 keeps a composed minus through a render, and refuses it like a hyphen', () => {
    const { rerender } = render(<NumberField label="Amount" minValue={0} defaultValue={3} />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
    /* eslint-disable testing-library/prefer-user-event -- user-event sends no composition events */
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: '\uff0d5' }, isComposing: true });
    rerender(<NumberField label="Quantity" minValue={0} defaultValue={3} />);
    expect(input).toHaveValue('\uff0d5');
    fireEvent.compositionEnd(input);
    /* eslint-enable testing-library/prefer-user-event */
    expect(input).toHaveValue('3');
  });

  it.each(['Tab', 'press'])(
    'UIC-NUMBER-FIELD-1.2 commits a composed minus when focus leaves by %s',
    async (way) => {
      const user = userEvent.setup();
      const onCommit = vi.fn();
      render(<NumberField label="Amount" onCommit={onCommit} />);
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
      await user.click(input);
      /* eslint-disable testing-library/prefer-user-event -- user-event sends no composition events */
      fireEvent.compositionStart(input);
      fireEvent.input(input, { target: { value: '\uff0d5' }, isComposing: true });
      /* eslint-enable testing-library/prefer-user-event */
      if (way === 'Tab') await user.tab();
      else await user.click(document.body);
      expect(input).toHaveValue('-5');
      expect(onCommit.mock.calls).toEqual([[-5]]);
    },
  );

  it('UIC-NUMBER-FIELD-1.2 lets the input method insert a dash itself', () => {
    render(<NumberField label="Amount" />);
    const input = screen.getByRole('textbox', { name: 'Amount' });
    const composed = new InputEvent('beforeinput', {
      data: '\uff0d',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(composed);
    expect(composed.defaultPrevented).toBe(false);
  });

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-2.1 commits –5 the browser fills in', () => {
    const onCommit = vi.fn();
    render(<NumberField label="Amount" onCommit={onCommit} />);
    const input = screen.getByRole('textbox', { name: 'Amount' });
    /* eslint-disable testing-library/prefer-user-event -- user-event cannot autofill an input without focus */
    fireEvent.input(input, { target: { value: '\u20135' } });
    fireEvent(input, new Event('change', { bubbles: true }));
    /* eslint-enable testing-library/prefer-user-event */
    expect(onCommit.mock.calls).toEqual([[-5]]);
    expect(input).toHaveValue('-5');
  });
});
