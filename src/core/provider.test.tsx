import { render, renderHook, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../test/hooks.js';
import { Link, useLocale } from '../primitives/index.js';
import { numberCodec } from '../utils/json-codec.js';
import { requireDefined } from '../utils/require-defined.js';
import { FileCircuitBoardGlyph } from './file-glyphs.js';
import {
  CheckGlyph,
  checkPath,
  CloseGlyph,
  CutGlyph,
  type GlyphComponentProps,
  xMarkPath,
} from './glyphs.js';
import { en, fr } from './locales/index.js';
import {
  Glyph,
  UiLink,
  UiProvider,
  useFormatMessage,
  useGlyph,
  usePersistentState,
  useStorage,
  useText,
} from './provider.js';
import { createMemoryStorage, createSafeStorage, type UiStorage } from './storage.js';
import { defineTranslation, getDefaultText } from './strings.js';
import { commonStrings, timelineStrings } from './strings/index.js';
import { AlignMiddleCenterGlyph, TableBorderBottomGlyph } from './table-glyphs.js';
import { SuperscriptGlyph } from './text-glyphs.js';
import { SphereFacetedGlyph, SphereWireframeGlyph } from './view-glyphs.js';

const defaultStrings = getDefaultText(commonStrings, timelineStrings);

function Probe() {
  const strings = useText(commonStrings, timelineStrings);
  return (
    <button type="button" aria-label={strings.close} data-count={strings.itemCount(2)}>
      <Glyph icon={CloseGlyph} className="ui-probe__close" />
      <Glyph icon={CheckGlyph} className="ui-probe__check" />
    </button>
  );
}

function glyphMarkup(container: HTMLElement, slot: string) {
  return container.querySelector(`.ui-probe__${slot}`)?.outerHTML;
}

/** A default glyph: the Heroicons outline path on a 24px view box with a 1.5 stroke. */
function outlineGlyph(path: string, name: string, slot: string) {
  return renderToStaticMarkup(
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.5}
      stroke="currentColor"
      aria-hidden="true"
      className={`ui-glyph ui-probe__${slot}`}
      data-glyph={name}
      focusable="false"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>,
  );
}

function StarGlyph(props: GlyphComponentProps) {
  return <svg {...props} data-glyph="star" />;
}

describe('UiProvider defaults', () => {
  it('UIC-PROVIDER-1.1 works without a provider using the vendored Heroicons glyphs and English strings', () => {
    const { container } = render(<Probe />);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('data-count', '2 items');
    expect(glyphMarkup(container, 'close')).toBe(outlineGlyph(xMarkPath, 'close', 'close'));
    expect(glyphMarkup(container, 'check')).toBe(outlineGlyph(checkPath, 'check', 'check'));
  });

  it('UIC-PROVIDER-2.1 draws glyphs as decoration with the glyph hooks', () => {
    const { container } = render(<Glyph icon={CloseGlyph} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg).toHaveAttribute('data-glyph', 'close');
    expectHooksMatchSpec(container, 'PROVIDER');
  });

  it('UIC-PROVIDER-2.1 UIC-PROVIDER-3.1 resolves glyph overrides with an explicit fallback', () => {
    expect(CloseGlyph.glyphName).toBe('close');
    expect(defaultStrings.close).toBe('Close');
    const { result } = renderHook(() => useGlyph('check', StarGlyph));
    expect(result.current).toBe(StarGlyph);
  });
});

describe('drawn glyphs', () => {
  it('UIC-PROVIDER-2.1 draws a border glyph as a dotted grid of thin strokes and one solid edge', () => {
    const { container } = render(<Glyph icon={TableBorderBottomGlyph} />);
    const strokes = [...container.querySelectorAll('path')];
    expect(container.querySelector('svg')).toHaveAttribute('data-glyph', 'table-border-bottom');
    expect(strokes).toHaveLength(4);
    for (const dotted of strokes.slice(0, 3)) {
      expect(dotted).toHaveAttribute('stroke-width', '1');
      expect(dotted).toHaveAttribute('stroke-dasharray');
    }
    expect(strokes[3]).toHaveAttribute('d', 'M2.25 19.5h19.5');
    expect(strokes[3]).not.toHaveAttribute('stroke-dasharray');
  });

  it('UIC-PROVIDER-2.1 draws the circuit board glyph in its own colors, not the text color', () => {
    const { container } = render(<Glyph icon={FileCircuitBoardGlyph} />);
    const [board, traces, pads] = container.querySelectorAll('path');
    expect(container.querySelector('svg')).toHaveAttribute('stroke', 'currentColor');
    expect(board).toHaveAttribute('fill', '#2e7d32');
    expect(traces).toHaveAttribute('stroke', '#81c784');
    expect(traces).not.toHaveAttribute('fill');
    expect(pads).toHaveAttribute('fill', '#f5c04a');
  });

  it('UIC-PROVIDER-2.1 draws the spheres at 0.5, fading the faceted facets and the wireframe rear edges', () => {
    const faceted = render(<Glyph icon={SphereFacetedGlyph} />).container.querySelectorAll('path');
    const { container } = render(<Glyph icon={SphereWireframeGlyph} />);
    const [outline, front, rear] = container.querySelectorAll('path');
    expect(faceted).toHaveLength(2);
    expect(faceted[0]).toHaveAttribute('stroke-width', '0.5');
    expect(faceted[0]).not.toHaveAttribute('stroke-opacity');
    expect(faceted[1]).toHaveAttribute('stroke-width', '0.5');
    expect(faceted[1]).toHaveAttribute('stroke-opacity', '0.25');
    expect(outline).toHaveAttribute('d', faceted[0]?.getAttribute('d'));
    expect(front).toHaveAttribute('d', faceted[1]?.getAttribute('d'));
    expect(outline).toHaveAttribute('stroke-width', '0.5');
    expect(front).toHaveAttribute('stroke-width', '0.5');
    expect(front).not.toHaveAttribute('stroke-opacity');
    expect(rear).toHaveAttribute('stroke-width', '0.5');
    expect(rear).toHaveAttribute('stroke-opacity', '0.35');
  });

  it('UIC-PROVIDER-2.2 replaces a document formatting glyph like any other', () => {
    const { container } = render(
      <UiProvider glyphs={{ superscript: StarGlyph }}>
        <Glyph icon={SuperscriptGlyph} />
      </UiProvider>,
    );
    expect(container.querySelector('svg')).toHaveAttribute('data-glyph', 'star');
  });

  it('UIC-PROVIDER-2.2 replaces a tabular formatting glyph by its key and keeps the caller props', () => {
    const { container } = render(
      <UiProvider glyphs={{ cut: StarGlyph }}>
        <Glyph icon={CutGlyph} />
        <Glyph icon={AlignMiddleCenterGlyph} className="caller" />
      </UiProvider>,
    );
    const [cut, align] = container.querySelectorAll('svg');
    expect(cut).toHaveAttribute('data-glyph', 'star');
    expect(align).toHaveAttribute('data-glyph', 'align-middle-center');
    expect(align).toHaveAttribute('aria-hidden', 'true');
    expect(align).toHaveClass('caller');
    expect(renderToStaticMarkup(<Glyph icon={CutGlyph} />)).toContain('data-glyph="cut"');
  });
});

describe('glyph replacement', () => {
  it('UIC-PROVIDER-2.2 replacing one glyph changes only that glyph', () => {
    const { container } = render(
      <UiProvider glyphs={{ close: StarGlyph }}>
        <Probe />
      </UiProvider>,
    );
    const close = container.querySelector('.ui-probe__close');
    expect(close).toHaveAttribute('data-glyph', 'star');
    expect(close).toHaveAttribute('aria-hidden', 'true');
    expect(glyphMarkup(container, 'check')).toBe(outlineGlyph(checkPath, 'check', 'check'));
  });
});

function ListProbe() {
  const strings = useText(commonStrings, timelineStrings);
  return (
    <output>
      {[
        strings.itemCount(0),
        strings.itemCount(1200),
        strings.timelineAssignedTo(['A', 'B', 'C']),
      ].join(' | ')}
    </output>
  );
}

function HostProbe() {
  const format = useFormatMessage();
  return (
    <output>
      {format('{count, plural, one {# guest} other {# guests}}: {names}', {
        count: 3,
        names: ['Ana', 'Ben', 'Chloé'],
      })}
    </output>
  );
}

describe('text', () => {
  it('UIC-PROVIDER-3.1 UIC-PROVIDER-3.2 replaces text by key with messages, including counted text', () => {
    render(
      <UiProvider
        messages={{
          close: 'Fermer',
          itemCount: '{count, plural, one {# élément} other {# éléments}}',
        }}
      >
        <Probe />
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveAttribute(
      'data-count',
      '2 éléments',
    );
  });

  it('UIC-PROVIDER-3.3 switches every component below to a new language when the props change', () => {
    const { rerender } = render(
      <UiProvider locale="en-US" translation={en}>
        <Probe />
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveAttribute('data-count', '2 items');
    rerender(
      <UiProvider locale="ja-JP" messages={{ close: '閉じる', itemCount: '{count} 件' }}>
        <Probe />
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: '閉じる' })).toHaveAttribute('data-count', '2 件');
  });

  it('UIC-PROVIDER-3.3 keeps compiled messages when unrelated provider services change', () => {
    const messages = { close: 'Dismiss' };
    let storage = createMemoryStorage();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UiProvider storage={storage}>
        <UiProvider messages={messages}>{children}</UiProvider>
      </UiProvider>
    );
    const { result, rerender } = renderHook(() => useText(commonStrings, timelineStrings), {
      wrapper,
    });
    const strings = result.current;
    storage = createMemoryStorage();
    rerender();
    expect(result.current).toBe(strings);
    expect(result.current.close).toBe('Dismiss');
  });

  it('UIC-PROVIDER-3.3 UIC-PROVIDER-3.6 changes the active language without recompiling inherited messages', () => {
    let language = 'en';
    let replaceCount = false;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <UiProvider
        locale="en-US"
        translation={defineTranslation(language, {})}
        messages={replaceCount ? { itemCount: en.messages.itemCount } : undefined}
      >
        {children}
      </UiProvider>
    );
    const { result, rerender } = renderHook(
      () => {
        const strings = useText(commonStrings, timelineStrings);
        const format = useFormatMessage();
        return {
          strings,
          guests: format('{count, plural, one {# guest} other {# guests}}', { count: 0 }),
        };
      },
      { wrapper },
    );
    const english = result.current.strings;
    expect(result.current.guests).toBe('0 guests');

    language = 'fr';
    rerender();
    expect(result.current.strings).toBe(english);
    expect(result.current.guests).toBe('0 guest');

    replaceCount = true;
    rerender();
    const frenchOverride = result.current.strings;
    expect(frenchOverride.itemCount(0)).toBe('0 item');
    rerender();
    expect(result.current.strings).toBe(frenchOverride);

    language = 'en';
    rerender();
    expect(result.current.strings.itemCount(0)).toBe('0 items');
    expect(result.current.guests).toBe('0 guests');
  });

  it('UIC-PROVIDER-3.4 follows the messages language for plurals and lists and the locale for numbers', () => {
    const messages = {
      itemCount: '{count, plural, one {# élément} other {# éléments}}',
      timelineAssignedTo: 'Attribué à {names}',
    };
    const { rerender } = render(
      <UiProvider locale="fr-FR" translation={defineTranslation('fr', messages)}>
        <ListProbe />
      </UiProvider>,
    );
    const french = '0 élément | 1\u202f200 éléments | Attribué à A, B et C';
    expect(screen.getByRole('status')).toHaveTextContent(french, { normalizeWhitespace: false });
    rerender(
      <UiProvider
        locale="fr-FR"
        translation={defineTranslation('fr', messages)}
        messages={{ itemCount: undefined, timelineAssignedTo: 'Pour {names}' }}
      >
        <ListProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      '0 élément | 1\u202f200 éléments | Pour A, B et C',
      {
        normalizeWhitespace: false,
      },
    );
    // A shipped language file carries its language: French plurals without saying so twice.
    rerender(
      <UiProvider locale="fr-FR" translation={fr}>
        <ListProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^0 élément \| 1\s200 éléments/);
    // Key overrides, here or in a nested provider, keep the language of the translation in effect.
    rerender(
      <UiProvider locale="fr-FR" translation={fr}>
        <UiProvider messages={{ itemCount: messages.itemCount }}>
          <ListProbe />
        </UiProvider>
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^0 élément \| 1\s200 éléments/);
  });

  it('UIC-PROVIDER-3.4 keeps English plurals and list words for English text in any locale', () => {
    const { rerender } = render(
      <UiProvider locale="ru-RU">
        <ListProbe />
      </UiProvider>,
    );
    // Russian rules would read 0 as "many", 1200 as "many" and 21 as "one".
    expect(screen.getByRole('status')).toHaveTextContent(
      /^0 items \| 1\s200 items \| Assigned to A, B, and C$/,
    );
    const { result } = renderHook(() => useText(commonStrings, timelineStrings), {
      wrapper: ({ children }) => <UiProvider locale="ru-RU">{children}</UiProvider>,
    });
    expect(result.current.moreItems(21)).toBe('21 more items');
    rerender(
      <UiProvider locale="fr-FR">
        <ListProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^0 items \| 1\s200 items/);
  });

  it('UIC-PROVIDER-3.2 UIC-PROVIDER-3.4 keeps the language of each message inherited by a partial translation', () => {
    render(
      <UiProvider
        translation={defineTranslation('es', { timelineAssignedTo: 'Asignado a {names}' })}
      >
        <UiProvider locale="fr-FR" translation={defineTranslation('fr', { close: 'Fermer' })}>
          <Probe />
          <ListProbe />
        </UiProvider>
      </UiProvider>,
    );
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /^0 items \| 1\s200 items \| Asignado a A, B y C$/,
      { normalizeWhitespace: false },
    );
  });

  it('UIC-PROVIDER-3.6 formats host messages in the provider language and locale', () => {
    const { rerender } = render(<HostProbe />);
    expect(screen.getByRole('status')).toHaveTextContent('3 guests: Ana, Ben, and Chloé');
    rerender(
      <UiProvider locale="es-ES">
        <HostProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('3 guests: Ana, Ben, and Chloé');
    rerender(
      <UiProvider locale="es-ES" translation={defineTranslation('es', {})}>
        <HostProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('3 guests: Ana, Ben y Chloé');
  });
});

function CheckStar(props: GlyphComponentProps) {
  return <svg {...props} data-glyph="check-star" />;
}

function StorageProbe() {
  return <output>{useStorage().getItem('shared')}</output>;
}

describe('nesting', () => {
  it('UIC-PROVIDER-1.2 merges glyphs and text over the parent provider', () => {
    const outerStorage = createMemoryStorage({ shared: '"outer"' });
    const { container } = render(
      <UiProvider
        glyphs={{ close: StarGlyph }}
        messages={{ close: 'Fermer' }}
        storage={outerStorage}
      >
        <UiProvider glyphs={{ check: CheckStar }} messages={{ next: 'Suivant' }}>
          <Probe />
          <StorageProbe />
        </UiProvider>
      </UiProvider>,
    );
    expect(container.querySelector('.ui-probe__close')).toHaveAttribute('data-glyph', 'star');
    expect(container.querySelector('.ui-probe__check')).toHaveAttribute('data-glyph', 'check-star');
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('"outer"');
  });
});

function LocaleProbe() {
  const { locale, direction } = useLocale();
  return <output>{`${locale} ${direction}`}</output>;
}

describe('locale', () => {
  it('UIC-PROVIDER-4.1 sets the React Aria locale and direction', () => {
    render(
      <UiProvider locale="ar-EG">
        <LocaleProbe />
      </UiProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('ar-EG rtl');
  });
});

const useOuterHref = (href: string) => `#outer${href}`;

describe('links', () => {
  it('UIC-PROVIDER-5.1 renders library links through the link renderer', () => {
    const { rerender } = render(<UiLink href="/docs">Docs</UiLink>);
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');

    rerender(
      <UiProvider
        renderLink={({ href, ...props }) => <a {...props} href={`#${href}`} data-routed="true" />}
      >
        <UiLink href="/docs">Docs</UiLink>
      </UiProvider>,
    );
    const link = screen.getByRole('link', { name: 'Docs' });
    expect(link).toHaveAttribute('href', '#/docs');
    expect(link).toHaveAttribute('data-routed', 'true');
  });

  it('UIC-PROVIDER-5.2 routes React Aria links through navigate', async () => {
    const navigate = vi.fn();
    render(
      <UiProvider navigate={navigate}>
        <Link href="/next">Next</Link>
      </UiProvider>,
    );
    await userEvent.click(screen.getByRole('link', { name: 'Next' }));
    expect(navigate).toHaveBeenCalledWith('/next', undefined);
  });

  it('UIC-PROVIDER-5.2 merges navigate and useHref through nested providers', async () => {
    const outer = vi.fn();
    const inner = vi.fn();
    render(
      <UiProvider navigate={outer} useHref={useOuterHref}>
        <UiProvider navigate={inner}>
          <Link href="/inner">Inner</Link>
        </UiProvider>
        <UiProvider useHref={(href) => `#app${href}`}>
          <Link href="/hrefed">Hrefed</Link>
        </UiProvider>
      </UiProvider>,
    );
    const innerLink = screen.getByRole('link', { name: 'Inner' });
    expect(innerLink).toHaveAttribute('href', '#outer/inner');
    await userEvent.click(innerLink);
    expect(inner).toHaveBeenCalledWith('/inner', undefined);
    const hrefed = screen.getByRole('link', { name: 'Hrefed' });
    expect(hrefed).toHaveAttribute('href', '#app/hrefed');
    await userEvent.click(hrefed);
    expect(outer).toHaveBeenCalledWith('/hrefed', undefined);
    expect(inner).toHaveBeenCalledTimes(1);
  });
});

function Counter({ storageKey }: { storageKey?: string }) {
  const [count, setCount] = usePersistentState(storageKey, 0, { codec: numberCodec });
  return (
    <button type="button" onClick={() => setCount((value) => value + 1)}>
      {`Count ${count}`}
    </button>
  );
}

describe('storage', () => {
  it('UIC-PROVIDER-6.1 persists through the storage adapter under the caller key', async () => {
    const storage = createMemoryStorage();
    const { unmount } = render(
      <UiProvider storage={storage}>
        <Counter storageKey="counter" />
      </UiProvider>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(storage.getItem('counter')).toBe('1');
    unmount();
    render(
      <UiProvider storage={storage}>
        <Counter storageKey="counter" />
      </UiProvider>,
    );
    expect(screen.getByRole('button')).toHaveTextContent('Count 1');
  });

  it('UIC-PROVIDER-6.1 keeps plain state without a key and memory storage without a provider', async () => {
    const { unmount } = render(<Counter storageKey="default-store" />);
    await userEvent.click(screen.getByRole('button'));
    unmount();
    render(
      <>
        <Counter storageKey="default-store" />
        <Counter />
      </>,
    );
    const [persisted, plain] = screen.getAllByRole('button');
    expect(persisted).toHaveTextContent('Count 1');
    expect(plain).toHaveTextContent('Count 0');
  });

  it('UIC-PROVIDER-6.2 falls back on unreadable values and survives throwing storage', async () => {
    render(
      <UiProvider storage={createMemoryStorage({ counter: '{not json' })}>
        <Counter storageKey="counter" />
      </UiProvider>,
    );
    expect(screen.getByRole('button')).toHaveTextContent('Count 0');

    const throwing: UiStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const safe = createSafeStorage(throwing);
    expect(safe.getItem('x')).toBeNull();
    expect(() => safe.setItem('x', '1')).not.toThrow();
    expect(() => safe.removeItem('x')).not.toThrow();

    render(
      <UiProvider storage={safe}>
        <Counter storageKey="other" />
      </UiProvider>,
    );
    const [, button] = screen.getAllByRole('button');
    await userEvent.click(requireDefined(button));
    expect(button).toHaveTextContent('Count 1');
  });
});
