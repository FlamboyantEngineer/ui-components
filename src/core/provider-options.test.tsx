import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { RelativeTime } from '../components/relative-time/relative-time.js';
import { I18nProvider, Link, useLocale as useAriaLocale } from '../primitives/index.js';
import { useTimeZone } from './clock.js';
import { CloseGlyph, PauseGlyph } from './glyphs.js';
import {
  type UiNavigate,
  UiProvider,
  useFormatMessage,
  useGlyph,
  useLocale,
  useText,
} from './provider.js';
import { commonStrings } from './strings/index.js';

// Optional provider options come and go without remounting the children (UIC-PROVIDER-3.3).

interface Options {
  locale?: string | undefined;
  navigate?: UiNavigate | undefined;
}

/** Shows the time zone a component below the provider, given `timeZone` or none, reads days in. */
function Zone({ label = 'Zone', timeZone }: { label?: string; timeZone?: string }) {
  return <output aria-label={label}>{useTimeZone(timeZone)}</output>;
}

const getNow = () => new Date('2026-03-10T12:00:10Z');
const aMinuteBefore = '2026-03-10T11:59:10Z';
const spyOnWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);
const minuteAgo = () => screen.getByText(/1 min/);

/** A draft field that counts its mounts and shows React Aria's locale. */
function Draft({ onMount }: { onMount: () => void }) {
  useEffect(onMount, [onMount]);
  return (
    <>
      <input aria-label="Draft" defaultValue="" />
      <output aria-label="Locale">{useAriaLocale().locale}</output>
      <Link href="#next">Next</Link>
    </>
  );
}

function setup(outer: Options, inner: Options) {
  const onMount = vi.fn();
  const tree = (nextOuter: Options, nextInner: Options) => (
    <UiProvider {...nextOuter}>
      <UiProvider {...nextInner}>
        <Draft onMount={onMount} />
      </UiProvider>
    </UiProvider>
  );
  const view = render(tree(outer, inner));
  const rerender = (nextOuter: Options, nextInner: Options) =>
    view.rerender(tree(nextOuter, nextInner));
  return { onMount, rerender };
}

const draft = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Draft' });
const shownLocale = () => screen.getByRole('status', { name: 'Locale' }).textContent;

function Count() {
  const format = useFormatMessage();
  return (
    <output aria-label="Count">
      {format('{n, number} {n, plural, one {fichier} other {fichiers}}', { n: 1234.5 })}
    </output>
  );
}

function Locale({ name }: { name: string }) {
  return <output aria-label={name}>{useLocale()}</output>;
}

function Host({ label, children }: { label: string; children: ReactNode }) {
  return (
    <UiProvider messages={{ close: label }} glyphs={{ close: PauseGlyph }}>
      {children}
    </UiProvider>
  );
}

/** Two readers of a zone that does not exist, under a provider that has one. */
const givenZone = (label: string) => (
  <UiProvider timeZone="Asia/Tokyo" getNow={getNow}>
    <Zone label={label} timeZone="Venus/Base" />
    <RelativeTime value={aMinuteBefore} timeZone="Venus/Base" />
  </UiProvider>
);

describe('UiProvider options', () => {
  it('UIC-PROVIDER-3.3 UIC-PROVIDER-4.1 keeps the children while a locale comes and goes', async () => {
    const user = userEvent.setup();
    const { onMount, rerender } = setup({}, {});
    const browserLocale = shownLocale();
    await user.type(draft(), 'unsaved draft');
    rerender({}, { locale: 'fr-FR' });
    expect(shownLocale()).toBe('fr-FR');
    rerender({ locale: 'de-DE' }, {});
    expect(shownLocale()).toBe('de-DE');
    rerender({}, {});
    expect(shownLocale()).toBe(browserLocale);
    expect(draft()).toHaveValue('unsaved draft');
    expect(draft()).toHaveFocus();
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('UIC-PROVIDER-3.3 UIC-PROVIDER-5.2 keeps the children while navigate comes and goes', async () => {
    const user = userEvent.setup();
    const outerNavigate = vi.fn();
    const innerNavigate = vi.fn();
    const { onMount, rerender } = setup({}, {});
    await user.type(draft(), 'unsaved draft');
    rerender({}, { navigate: innerNavigate });
    await user.click(screen.getByRole('link', { name: 'Next' }));
    expect(innerNavigate).toHaveBeenLastCalledWith('#next', undefined);
    rerender({ navigate: outerNavigate }, {});
    await user.click(screen.getByRole('link', { name: 'Next' }));
    expect(outerNavigate).toHaveBeenLastCalledWith('#next', undefined);
    rerender({}, {});
    window.location.hash = '';
    await user.click(screen.getByRole('link', { name: 'Next' }));
    expect(window.location.hash).toBe('#next');
    expect(innerNavigate).toHaveBeenCalledTimes(1);
    expect(outerNavigate).toHaveBeenCalledTimes(1);
    expect(draft()).toHaveValue('unsaved draft');
    expect(onMount).toHaveBeenCalledTimes(1);
  });

  it('UIC-PROVIDER-3.4 UIC-PROVIDER-4.1 formats its text in the locale of a host I18nProvider', () => {
    render(
      <I18nProvider locale="fr-FR">
        <UiProvider>
          <Count />
        </UiProvider>
      </I18nProvider>,
    );
    expect(screen.getByRole('status', { name: 'Count' })).toHaveTextContent(/^1\s234,5 fichiers$/);
  });

  it('UIC-PROVIDER-4.1 reports the locale its text and components format in', () => {
    render(
      <I18nProvider locale="fr-FR">
        <Locale name="No provider" />
        <UiProvider>
          <Locale name="Host locale" />
          <UiProvider locale="de-DE">
            <Locale name="Own locale" />
          </UiProvider>
        </UiProvider>
      </I18nProvider>,
    );
    expect(screen.getByRole('status', { name: 'No provider' })).toHaveTextContent('fr-FR');
    expect(screen.getByRole('status', { name: 'Host locale' })).toHaveTextContent('fr-FR');
    expect(screen.getByRole('status', { name: 'Own locale' })).toHaveTextContent('de-DE');
  });

  describe('settings Intl does not take', () => {
    it('UIC-PROVIDER-4.1 reads a locale written with an underscore', () => {
      const warn = spyOnWarn();
      render(
        <UiProvider locale="de_DE">
          <Locale name="Own locale" />
          <Count />
        </UiProvider>,
      );
      expect(screen.getByRole('status', { name: 'Own locale' })).toHaveTextContent('de-DE');
      expect(screen.getByRole('status', { name: 'Count' })).toHaveTextContent('1.234,5');
      expect(warn).not.toHaveBeenCalled();
    });

    it.each(['C', 'en-US@posix', ''])(
      'UIC-PROVIDER-4.1 falls back to the outer locale for %j, naming the prop once',
      (locale) => {
        const warn = spyOnWarn();
        const page = (
          <UiProvider locale="fr-FR">
            <UiProvider locale={locale}>
              <Locale name="Own locale" />
            </UiProvider>
          </UiProvider>
        );
        const { rerender } = render(page);
        rerender(page);
        expect(screen.getByRole('status', { name: 'Own locale' })).toHaveTextContent('fr-FR');
        const messages = warn.mock.calls.map(([message]) => String(message));
        expect(messages).toEqual(locale ? [expect.stringContaining(`locale "${locale}"`)] : []);
      },
    );

    it('UIC-PROVIDER-8.1 falls back to the outer time zone for one that does not exist', () => {
      const warn = spyOnWarn();
      render(
        <UiProvider timeZone="Asia/Tokyo">
          <UiProvider timeZone="Mars/Base" getNow={getNow}>
            <Zone />
            <RelativeTime value={aMinuteBefore} />
          </UiProvider>
        </UiProvider>,
      );
      expect(screen.getByRole('status', { name: 'Zone' })).toHaveTextContent('Asia/Tokyo');
      expect(minuteAgo()).toBeInTheDocument();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('timeZone "Mars/Base"'));
    });

    it("UIC-PROVIDER-8.1 ignores an unknown time zone given to a component for the provider's", () => {
      const warn = spyOnWarn();
      const { rerender } = render(givenZone('Zone'));
      expect(screen.getByRole('status', { name: 'Zone' })).toHaveTextContent('Asia/Tokyo');
      expect(minuteAgo()).toBeInTheDocument();
      rerender(givenZone('Zone again'));
      expect(screen.getByRole('status', { name: 'Zone again' })).toHaveTextContent('Asia/Tokyo');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('timeZone "Venus/Base"'));
    });

    it('UIC-PROVIDER-8.1 reads an empty time zone as none, also beside a clock', () => {
      const warn = spyOnWarn();
      render(
        <UiProvider timeZone="Asia/Tokyo">
          <UiProvider timeZone="" getNow={getNow}>
            <Zone />
            <RelativeTime value={aMinuteBefore} />
          </UiProvider>
        </UiProvider>,
      );
      expect(screen.getByRole('status', { name: 'Zone' })).toHaveTextContent('Asia/Tokyo');
      expect(minuteAgo()).toBeInTheDocument();
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it('UIC-PROVIDER-3.3 republishes nothing for inline messages and icons that hold the same entries', () => {
    const onRender = vi.fn();
    function Consumer() {
      const strings = useText(commonStrings);
      const Glyph = useGlyph('close', CloseGlyph);
      onRender();
      return <output aria-label="Close text">{`${strings.close} ${Glyph === PauseGlyph}`}</output>;
    }
    const child = <Consumer />;
    const { rerender } = render(<Host label="Shut">{child}</Host>);
    expect(onRender).toHaveBeenCalledTimes(1);
    rerender(<Host label="Shut">{child}</Host>);
    rerender(<Host label="Shut">{child}</Host>);
    expect(onRender).toHaveBeenCalledTimes(1);
    rerender(<Host label="Dismiss">{child}</Host>);
    expect(onRender).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('status', { name: 'Close text' })).toHaveTextContent('Dismiss true');
  });
});
