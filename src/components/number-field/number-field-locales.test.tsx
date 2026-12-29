import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { NumberField } from './number-field.js';

const units = { unit: 'mm', conversions: { cm: 10 } };

/** The three number field variants that read typed text: plain, exact decimal and with units. */
const variants = {
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- each variant commits its own value type; the test records them alike
  plain: (onCommit: (value: unknown) => void) => <NumberField label="Amount" onCommit={onCommit} />,
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- each variant commits its own value type; the test records them alike
  decimal: (onCommit: (value: unknown) => void) => (
    <NumberField label="Amount" valueType="decimal" onCommit={onCommit} />
  ),
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- each variant commits its own value type; the test records them alike
  units: (onCommit: (value: unknown) => void) => (
    <NumberField label="Amount" units={units} onCommit={onCommit} />
  ),
} as const;

/** The spinbutton of the decimal and unit variants, or the plain field's text box. */
function amountInput() {
  return (
    screen.queryByRole('textbox', { name: 'Amount' }) ??
    screen.getByRole('spinbutton', { name: 'Amount' })
  );
}

async function typeIn(locale: string, variant: keyof typeof variants, keys: string) {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  render(<UiProvider locale={locale}>{variants[variant](onCommit)}</UiProvider>);
  const input = amountInput();
  await user.click(input);
  await user.keyboard(keys);
  await user.keyboard('{Enter}');
  return { input, value: onCommit.mock.lastCall?.[0] as unknown };
}

describe('NumberField typed decimal sign', () => {
  // Locales whose decimal sign is not the dot and whose grouping sign is not the dot either.
  const commaLocales = [
    ['fr-CA', '0,25'],
    ['fr-FR', '0,25'],
    ['nb-NO', '0,25'],
    ['ru-RU', '0,25'],
  ] as const;

  for (const [locale, shown] of commaLocales) {
    for (const variant of ['plain', 'decimal', 'units'] as const) {
      it(`UIC-NUMBER-FIELD-1.2 reads a typed dot as the decimal sign in ${locale} (${variant})`, async () => {
        const { input, value } = await typeIn(locale, variant, '0.25');
        expect(value).toBe(variant === 'decimal' ? '0.25' : 0.25);
        expect(input).toHaveValue(shown);
      });
    }
  }

  for (const locale of ['en-US', 'de-CH'] as const) {
    for (const variant of ['plain', 'decimal', 'units'] as const) {
      it(`UIC-NUMBER-FIELD-1.2 reads the dot as the decimal sign in ${locale} (${variant})`, async () => {
        const { value } = await typeIn(locale, variant, '0.25');
        expect(value).toBe(variant === 'decimal' ? '0.25' : 0.25);
      });
    }
  }

  // Locales with their own digits, where a keyboard of Latin digits types the dot as the decimal sign.
  for (const locale of ['ar-EG', 'fa-IR', 'ur-IN'] as const) {
    for (const variant of ['plain', 'decimal', 'units'] as const) {
      it(`UIC-NUMBER-FIELD-1.2 keeps a dot typed after Latin digits in ${locale} (${variant})`, async () => {
        const { value } = await typeIn(locale, variant, '1234.5');
        expect(value).toBe(variant === 'decimal' ? '1234.5' : 1234.5);
      });
    }
  }

  for (const locale of ['ar-EG', 'fa-IR', 'ps-AF'] as const) {
    it(`UIC-NUMBER-FIELD-1.2 reads a dot typed after the locale's own digits in ${locale}`, async () => {
      const digits = new Intl.NumberFormat(locale, { useGrouping: false });
      const { value } = await typeIn(locale, 'plain', `${digits.format(12)}.${digits.format(5)}`);
      expect(value).toBe(12.5);
    });
  }

  it('UIC-NUMBER-FIELD-1.2 still reads the locale decimal sign and the grouping in fr-CA', async () => {
    const { value } = await typeIn('fr-CA', 'plain', '1 234,5');
    expect(value).toBe(1234.5);
  });

  it('UIC-NUMBER-FIELD-1.2 reads a dot typed into the middle of a number in nb-NO', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <UiProvider locale="nb-NO">
        <NumberField label="Amount" defaultValue={125} onCommit={onCommit} />
      </UiProvider>,
    );
    const input = amountInput();
    await user.click(input);
    await user.keyboard('{End}{ArrowLeft}{ArrowLeft}.');
    expect(input).toHaveValue('1,25');
    await user.keyboard('{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(1.25);
  });
});

describe('NumberField negative zero', () => {
  for (const variant of ['plain', 'decimal', 'units'] as const) {
    it(`UIC-NUMBER-FIELD-2.1 shows a typed -0 as 0 when typing ends (${variant})`, async () => {
      const { input, value } = await typeIn('en-US', variant, '-0');
      expect(Object.is(value, -0)).toBe(false);
      expect(value).toBe(variant === 'decimal' ? '0' : 0);
      expect(input).toHaveValue('0');
    });
  }
});

describe('NumberField negative zero over zero', () => {
  it('UIC-NUMBER-FIELD-2.1 shows -0 typed over a zero value as 0', async () => {
    const user = userEvent.setup();
    render(<NumberField label="Amount" defaultValue={0} />);
    const input = amountInput();
    await user.clear(input);
    await user.type(input, '-0');
    await user.tab();
    expect(input).toHaveValue('0');
  });
});

describe('NumberField malformed grouping', () => {
  for (const variant of ['plain', 'decimal', 'units'] as const) {
    it(`UIC-NUMBER-FIELD-1.2 refuses 1.5 in German and keeps the text (${variant})`, async () => {
      const { input, value } = await typeIn('de-DE', variant, '1.5');
      expect(value).toBeUndefined();
      expect(input).toHaveValue('1.5');
      expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it(`UIC-NUMBER-FIELD-1.2 still reads 1.234,5 in German (${variant})`, async () => {
      const { value } = await typeIn('de-DE', variant, '1.234,5');
      expect(value).toBe(variant === 'decimal' ? '1234.5' : 1234.5);
    });
  }

  it('UIC-NUMBER-FIELD-1.2 reports the plain field refusal until the text is edited', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = render(
      <UiProvider locale="de-DE">
        <NumberField label="Amount" defaultValue={7} onCommit={onCommit} />
      </UiProvider>,
    );
    const input = amountInput();
    await user.clear(input);
    await user.type(input, '1.5');
    await user.tab();
    expect(input).toHaveValue('1.5');
    expect(container.querySelector('.ui-field__message')).toHaveTextContent('Enter a number.');
    expect(onCommit).not.toHaveBeenCalledWith(15);
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('1.5');
    await user.clear(input);
    await user.type(input, '1,5{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(1.5);
    expect(input).toHaveValue('1,5');
    expect(container.querySelector('.ui-field__message')?.textContent ?? '').toBe('');
  });
});

describe('NumberField currency symbols that hold a dot', () => {
  for (const [locale, currency] of [
    ['es-PA', 'PAB'],
    ['si-LK', 'LKR'],
  ] as const) {
    it(`UIC-NUMBER-FIELD-1.2 stays valid when ${currency} in ${locale} is left untouched`, async () => {
      const user = userEvent.setup();
      render(
        <UiProvider locale={locale}>
          <NumberField
            label="Amount"
            defaultValue={5.5}
            formatOptions={{ style: 'currency', currency }}
          />
        </UiProvider>,
      );
      const input = amountInput();
      await user.click(input);
      await user.tab();
      expect(input).not.toHaveAttribute('aria-invalid', 'true');
      expect(input).toHaveDisplayValue(/5\.50/);
    });
  }
});

const paste = async (locale: string, variant: keyof typeof variants, text: string) => {
  const user = userEvent.setup();
  const onCommit = vi.fn();
  const { unmount } = render(
    <UiProvider locale={locale}>{variants[variant](onCommit)}</UiProvider>,
  );
  const input = amountInput();
  await user.click(input);
  await user.paste(text);
  await user.tab();
  return { user, input, onCommit, unmount };
};

describe('NumberField pasted grouping', () => {
  it.each([
    ['de-DE', '1.5'],
    ['de-DE', '12.50'],
    ['de-DE', '1,234.5'],
    ['en-US', '1,5'],
    ['en-US', '1.234,5'],
    ['en-US', ',5'],
    ['de-DE', '.5'],
  ])('UIC-NUMBER-FIELD-1.2 refuses in %s a pasted %s', async (locale, text) => {
    for (const variant of ['plain', 'decimal', 'units'] as const) {
      const { input, onCommit, unmount } = await paste(locale, variant, text);
      expect(onCommit).not.toHaveBeenCalled();
      expect(input).toHaveValue(text);
      expect(input).toHaveAttribute('aria-invalid', 'true');
      unmount();
    }
  });

  it('UIC-NUMBER-FIELD-1.2 reads a pasted 1.234,5 in German, also over a refused text', async () => {
    const { user, input, onCommit } = await paste('de-DE', 'plain', '1.5');
    await user.tripleClick(input);
    await user.paste('1.234,5');
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith(1234.5);
    expect(input).toHaveValue('1.234,5');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('UIC-NUMBER-FIELD-1.2 lets the kept value pasted over a refused text stand', async () => {
    const user = userEvent.setup();
    render(
      <UiProvider locale="de-DE">
        <NumberField label="Amount" defaultValue={7} />
      </UiProvider>,
    );
    const input = amountInput();
    await user.tripleClick(input);
    await user.paste('1.5');
    expect(input).toHaveValue('1.5');
    await user.tripleClick(input);
    await user.paste('7');
    await user.tab();
    expect(input).toHaveValue('7');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
  });
});

describe('NumberField in another locale', () => {
  it.each([
    ['ar-EG', 'de-DE'],
    ['en-US', 'ar-EG'],
    ['ar-EG', 'ar-AE'],
  ])('UIC-NUMBER-FIELD-1.2 writes its value again when %s becomes %s', async (before, after) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const page = (locale: string) => (
      <UiProvider locale={locale}>
        <NumberField label="Amount" defaultValue={1234.5} onChange={onChange} />
      </UiProvider>
    );
    const { rerender } = render(page(before));
    rerender(page(after));
    const input = amountInput();
    expect(input).toHaveValue(new Intl.NumberFormat(after).format(1234.5));
    await user.click(input);
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue(new Intl.NumberFormat(after).format(1235));
    expect(onChange.mock.calls).toEqual([[1235]]);
  });
});
