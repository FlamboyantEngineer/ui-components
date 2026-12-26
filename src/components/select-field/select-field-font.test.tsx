import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubOffscreenCanvas } from '../../../test/canvas.js';
import { recordResizes } from '../../../test/observers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { SelectField, type SelectFieldOption } from './select-field.js';

const styles: SelectFieldOption[] = [
  { id: 'body', label: 'Body' },
  { id: 'heading', label: 'Heading' },
];

/** A canvas whose text is 7 pixels a character, or 9 in a bold font. */
function stubCanvas() {
  const context = {
    font: '',
    measured: [] as string[],
    measureText(text: string) {
      context.measured.push(text);
      return { width: text.length * (context.font.includes('700') ? 9 : 7) };
    },
  };
  stubOffscreenCanvas(context);
  return context;
}

function addSheet(css: string) {
  const sheet = document.createElement('style');
  sheet.textContent = css;
  document.head.append(sheet);
  return sheet;
}

afterEach(() => {
  document.head.replaceChildren();
  vi.unstubAllGlobals();
});

describe('SelectField label font', () => {
  it('UIC-SELECT-FIELD-2.2 measures its labels in the font of the value label, not the trigger', async () => {
    stubCanvas();
    addSheet('.ui-select-field__value-label { font-weight: 700; }');
    const { container } = render(<SelectField label="Style" options={styles} placeholder="Pick" />);
    const select = () => container.querySelector<HTMLElement>('.ui-select-field__select');
    // "Heading" is seven characters at 9 pixels each in bold.
    await waitFor(() =>
      expect(select()?.style.getPropertyValue('--ui-select-field-label-width')).toBe('63px'),
    );
  });

  it('UIC-SELECT-FIELD-2.2 measures again when a new choice is drawn in another font', async () => {
    stubCanvas();
    addSheet('.heavy .ui-select-field__value-label { font-weight: 700; }');
    const { container, rerender } = render(
      <SelectField label="Style" options={styles} placeholder="Pick" value="body" />,
    );
    const select = () => container.querySelector<HTMLElement>('.ui-select-field__select');
    await waitFor(() =>
      expect(select()?.style.getPropertyValue('--ui-select-field-label-width')).toBe('49px'),
    );
    rerender(
      <SelectField
        label="Style"
        options={styles}
        placeholder="Pick"
        value="heading"
        className="heavy"
      />,
    );
    await waitFor(() =>
      expect(select()?.style.getPropertyValue('--ui-select-field-label-width')).toBe('63px'),
    );
  });

  it('UIC-SELECT-FIELD-2.2 measures again when its label takes another font, not another width', async () => {
    const { report } = recordResizes();
    const canvas = stubCanvas();
    addSheet('.heavy .ui-select-field__value-label { font-weight: 700; }');
    const { container } = render(<SelectField label="Style" options={styles} placeholder="Pick" />);
    const select = () => container.querySelector<HTMLElement>('.ui-select-field__select');
    const label = requireDefined(container.querySelector('.ui-select-field__value-label'));
    await waitFor(() =>
      expect(select()?.style.getPropertyValue('--ui-select-field-label-width')).toBe('49px'),
    );
    const measured = canvas.measured.length;
    const resize = () => act(() => report(label));
    resize();
    expect(canvas.measured).toHaveLength(measured);
    // A host's own class, such as a density, changes the font without rendering the field.
    container.classList.add('heavy');
    resize();
    expect(select()?.style.getPropertyValue('--ui-select-field-label-width')).toBe('63px');
  });

  it('UIC-SELECT-FIELD-2.2 measures each label once across selects and re-renders', async () => {
    const canvas = stubCanvas();
    let reads = 0;
    // Options that count how often anything reads their labels.
    const counted = styles.map((style) => ({
      id: style.id,
      get label() {
        reads += 1;
        return style.label;
      },
    }));
    // A new element each time, so React renders the selects again.
    const form = () => (
      <>
        <SelectField label="First" options={counted} placeholder="Pick" />
        <SelectField label="Second" options={counted} placeholder="Pick" />
      </>
    );
    const { container, rerender } = render(form());
    await waitFor(() =>
      expect(
        container
          .querySelector<HTMLElement>('.ui-select-field__select')
          ?.style.getPropertyValue('--ui-select-field-label-width'),
      ).toBe('49px'),
    );
    // The placeholder and the two labels, measured by the first select only.
    expect([...canvas.measured].sort()).toEqual(['Body', 'Heading', 'Pick']);
    const read = reads;
    rerender(form());
    rerender(form());
    expect(canvas.measured).toHaveLength(3);
    // Rendering again with the same options neither measures nor reads them.
    expect(reads).toBe(read);
  });

  it("UIC-SELECT-FIELD-2.2 keeps a multiple select's chips while its choices stay the same", () => {
    stubCanvas();
    let reads = 0;
    const counted = styles.map((style) => ({
      id: style.id,
      get label() {
        reads += 1;
        return style.label;
      },
    }));
    const form = () => (
      <SelectField
        label="Styles"
        selectionMode="multiple"
        options={counted}
        defaultValue={['body', 'heading']}
      />
    );
    const { rerender } = render(form());
    expect(screen.getAllByRole('row')).toHaveLength(2);
    const read = reads;
    rerender(form());
    rerender(form());
    // Neither the measured texts, the list's rows nor the chips read the options again.
    expect(reads).toBe(read);
  });
});
