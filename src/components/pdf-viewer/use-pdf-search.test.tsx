import { act, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { elementOf } from '../../../test/elements.js';
import {
  createEngine,
  renderReady,
  renderViewer,
  searchStatus as status,
  stubLayout,
} from '../../../test/pdf-fixtures.js';
import type { PdfSearchControls } from './use-pdf-search.js';

const currentMatchPage = (container: HTMLElement) => {
  const current = container.querySelector('.ui-pdf-viewer__match[data-current]');
  const pages = [...container.querySelectorAll('.ui-pdf-viewer__page')];
  return pages.indexOf(elementOf(current?.closest('.ui-pdf-viewer__page'), 'Element'));
};

function CallerFind({ search }: { search: PdfSearchControls }) {
  return (
    <div>
      <button type="button" onClick={() => search.setQuery('pear')}>
        Find pears
      </button>
      <output aria-label="Matches">
        {search.isPending ? 'busy' : `${search.current + 1}/${search.total}`}
      </output>
      <button type="button" onClick={search.findPrevious}>
        Back
      </button>
      <button type="button" onClick={search.findNext}>
        Forward
      </button>
    </div>
  );
}

const renderSearch = (search: PdfSearchControls) => <CallerFind search={search} />;

describe('PdfViewer find owned by the caller', () => {
  it('UIC-PDF-VIEWER-5.4 searches the caller query and reports typed queries', async () => {
    const onSearchQueryChange = vi.fn();
    const view = await renderReady({ searchQuery: 'pear', onSearchQueryChange });
    const field = screen.getByRole('searchbox', { name: 'Find in document' });
    expect(field).toHaveValue('pear');
    await waitFor(() => expect(status()).toHaveTextContent('1 of 2'));

    await userEvent.type(field, 's');
    expect(onSearchQueryChange).toHaveBeenLastCalledWith('pears');
    expect(field).toHaveValue('pear');

    view.update({ searchQuery: 'harvest', onSearchQueryChange });
    expect(field).toHaveValue('harvest');
    await waitFor(() => expect(status()).toHaveTextContent('1 of 4'));
    await userEvent.keyboard('{Escape}');
    expect(onSearchQueryChange).toHaveBeenLastCalledWith('');
  });

  it('UIC-PDF-VIEWER-5.5 keeps a readable first match with a non-finite index or reveal request', async () => {
    const view = await renderReady({
      searchQuery: 'harvest',
      matchIndex: Number.NaN,
      matchRevealRequest: Number.NaN,
    });
    await waitFor(() => expect(status()).toHaveTextContent('1 of 4'));
    view.update({ searchQuery: 'harvest', matchIndex: Infinity, matchRevealRequest: Number.NaN });
    expect(status()).toHaveTextContent('1 of 4');
  });

  it('UIC-PDF-VIEWER-5.5 follows the caller match, wrapping it, and proposes steps', async () => {
    const onMatchIndexChange = vi.fn();
    const props = { searchQuery: 'harvest', onMatchIndexChange };
    const view = await renderReady({ ...props, matchIndex: 0 });
    // The status and the report of the followed match land in separate commits: wait for both.
    await waitFor(() => {
      expect(status()).toHaveTextContent('1 of 4');
      expect(onMatchIndexChange).toHaveBeenLastCalledWith(0);
    });

    await userEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(onMatchIndexChange).toHaveBeenLastCalledWith(1);
    expect(status()).toHaveTextContent('1 of 4');
    await userEvent.type(screen.getByRole('searchbox'), '{Shift>}{Enter}{/Shift}');
    expect(onMatchIndexChange).toHaveBeenLastCalledWith(3);

    view.update({ ...props, matchIndex: 6 });
    expect(status()).toHaveTextContent('3 of 4');
    expect(currentMatchPage(view.container)).toBe(1);
    view.update({ ...props, matchIndex: -1 });
    expect(status()).toHaveTextContent('4 of 4');
    expect(currentMatchPage(view.container)).toBe(2);
  });

  it('UIC-COMPOSITION-5.1 UIC-PDF-VIEWER-5.5 keeps the current match once the caller lets go of it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = await renderReady({ searchQuery: 'harvest', matchIndex: 2 });
    await waitFor(() => expect(status()).toHaveTextContent('3 of 4'));
    view.update({ searchQuery: 'harvest' });
    expect(status()).toHaveTextContent('3 of 4');
  });

  it('UIC-PDF-VIEWER-5.6 draws the caller find controls in place of its own', async () => {
    const onSearchQueryChange = vi.fn();
    const view = await renderReady({ renderSearch, onSearchQueryChange });
    const toolbar = screen.getByRole('toolbar');
    expect(within(toolbar).queryByRole('searchbox')).not.toBeInTheDocument();
    expect(view.container.querySelector('.ui-pdf-viewer .ui-find-bar__status')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Find pears' }));
    expect(onSearchQueryChange).toHaveBeenLastCalledWith('pear');
    await waitFor(() =>
      expect(within(toolbar).getByRole('status', { name: 'Matches' })).toHaveTextContent('1/2'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Forward' }));
    expect(within(toolbar).getByRole('status', { name: 'Matches' })).toHaveTextContent('2/2');
    expect(currentMatchPage(view.container)).toBe(1);
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(currentMatchPage(view.container)).toBe(0);

    view.update({ renderSearch: () => null, searchQuery: 'harvest' });
    expect(within(toolbar).queryByRole('button', { name: 'Forward' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(view.container.querySelectorAll('.ui-pdf-viewer__match')).toHaveLength(4),
    );
  });

  it('UIC-PDF-VIEWER-5.5 reveals an unchanged controlled match only for a fresh request', async () => {
    stubLayout();
    const onMatchIndexChange = vi.fn();
    const props = { searchQuery: 'harvest', matchIndex: 0, onMatchIndexChange };
    const view = await renderReady({ ...props, matchRevealRequest: 0 });
    await waitFor(() => expect(status()).toHaveTextContent('1 of 4'));
    const scroller = screen.getByRole('document', { name: 'Report' });
    const mark = view.container.querySelector('.ui-pdf-viewer__match[data-current]');
    expect(mark).not.toBeNull();
    if (!mark) throw new Error('Expected a current match');
    const getBounds = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('ui-pdf-viewer__match')
        ? new DOMRect(0, 400 - scroller.scrollTop, 20, 20)
        : getBounds.call(this);
    });
    scroller.scrollTop = 1500;
    onMatchIndexChange.mockClear();
    view.update({ ...props, matchRevealRequest: 0 });
    view.update({ ...props, matchIndex: -0, matchRevealRequest: -0 });
    expect(scroller.scrollTop).toBe(1500);
    view.update({ ...props, matchRevealRequest: 1 });
    await waitFor(() => expect(scroller.scrollTop).toBeLessThan(500));
    expect(status()).toHaveTextContent('1 of 4');
    expect(onMatchIndexChange).not.toHaveBeenCalled();
  });

  it('UIC-PDF-VIEWER-5.7 toggles the find options from their menu', async () => {
    const onSearchOptionsChange = vi.fn();
    const view = await renderReady({ onSearchOptionsChange });
    await userEvent.type(screen.getByRole('searchbox'), 'Pear');
    expect(status()).toHaveTextContent('1 of 2');
    expect(view.container.querySelectorAll('.ui-pdf-viewer__match')).toHaveLength(2);

    await userEvent.click(screen.getByRole('button', { name: 'Find options' }));
    const menu = await screen.findByRole('menu');
    const options = within(menu).getAllByRole('menuitemcheckbox');
    expect(options.map((option) => option.textContent)).toEqual([
      'Highlight all',
      'Match case',
      'Ignore accents',
      'Whole words',
    ]);
    expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
    await userEvent.click(within(menu).getByRole('menuitemcheckbox', { name: 'Match case' }));
    expect(onSearchOptionsChange).toHaveBeenLastCalledWith({
      highlightAll: true,
      matchCase: true,
      ignoreAccents: false,
      wholeWords: false,
    });
    expect(status()).toHaveTextContent('1 of 1');
    await userEvent.click(within(menu).getByRole('menuitemcheckbox', { name: 'Highlight all' }));
    await userEvent.keyboard('{Escape}');
    // Focus goes back to the menu button once the menu has closed.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Find options' })).toHaveFocus());
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.type(screen.getByRole('searchbox'), 'harvest');
    expect(status()).toHaveTextContent('1 of 4');
    const matches = view.container.querySelectorAll('.ui-pdf-viewer__match');
    expect(matches).toHaveLength(1);
    expect(matches[0]).toHaveAttribute('data-current', 'true');
  });

  it('UIC-PDF-VIEWER-5.7 UIC-PDF-VIEWER-5.6 lets the caller own the find options', async () => {
    const onSearchOptionsChange = vi.fn();
    const seen: PdfSearchControls[] = [];
    const renderSearch = (search: PdfSearchControls) => {
      seen.push(search);
      return <CallerFind search={search} />;
    };
    const props = { searchQuery: 'pear', onSearchOptionsChange, renderSearch };
    const view = await renderReady({ ...props, searchOptions: { matchCase: true } });
    const matches = within(screen.getByRole('toolbar')).getByRole('status', { name: 'Matches' });
    await waitFor(() => expect(matches).toHaveTextContent('1/1'));
    expect(seen.at(-1)?.options).toEqual({
      highlightAll: true,
      matchCase: true,
      ignoreAccents: false,
      wholeWords: false,
    });
    act(() => seen.at(-1)?.setOptions({ wholeWords: true }));
    expect(onSearchOptionsChange).toHaveBeenLastCalledWith({ wholeWords: true });
    expect(matches).toHaveTextContent('1/1');

    view.update({ ...props, searchOptions: { wholeWords: true } });
    await waitFor(() => expect(matches).toHaveTextContent('1/2'));
  });
});

function ResultControls({ search }: { search: PdfSearchControls }) {
  return (
    <section aria-label="Search results">
      <output aria-label="Text state">{search.status}</output>
      <output aria-label="Current result">{search.current}</output>
      {search.results.map((result, index) => (
        <button type="button" key={index} onClick={() => search.selectResult(index)}>
          {`Page ${result.pageIndex + 1}: ${result.text.slice(result.start, result.end)}`}
        </button>
      ))}
    </section>
  );
}

it('UIC-PDF-VIEWER-5.9 exposes ordered source offsets and activates result rows', async () => {
  const user = userEvent.setup();
  const view = await renderReady({
    searchQuery: 'pear',
    renderSearch: (search) => <ResultControls search={search} />,
  });
  const first = await screen.findByRole('button', { name: 'Page 1: pear' });
  const second = screen.getByRole('button', { name: 'Page 2: Pear' });
  await user.click(second);
  expect(screen.getByRole('status', { name: 'Current result' })).toHaveTextContent('1');
  expect(currentMatchPage(view.container)).toBe(1);
  await user.click(first);
  expect(currentMatchPage(view.container)).toBe(0);
});

it('UIC-PDF-VIEWER-5.10 distinguishes unavailable text and extraction failure from no matches', async () => {
  const engine = createEngine({ lines: [['']] });
  const view = renderViewer(
    { searchQuery: 'pear', renderSearch: (search) => <ResultControls search={search} /> },
    engine,
  );
  await waitFor(() =>
    expect(screen.getByRole('status', { name: 'Text state' })).toHaveTextContent('unavailable'),
  );
  const failed = createEngine();
  const page = await failed.pdf.getPage(1);
  page.getTextContent.mockRejectedValue(new Error('Cannot extract text'));
  view.unmount();
  renderViewer(
    { searchQuery: 'pear', renderSearch: (search) => <ResultControls search={search} /> },
    failed,
  );
  await waitFor(() =>
    expect(screen.getByRole('status', { name: 'Text state' })).toHaveTextContent('error'),
  );
});

const textState = () => screen.getByRole('status', { name: 'Text state' });

it('UIC-PDF-VIEWER-5.10 asks again for the text of a page that failed once a new query is typed', async () => {
  const engine = createEngine();
  const page = await engine.pdf.getPage(1);
  page.getTextContent.mockRejectedValueOnce(new Error('Dropped request'));
  const props = {
    searchQuery: 'pear',
    renderSearch: (search: PdfSearchControls) => <ResultControls search={search} />,
  };
  const view = renderViewer(props, engine);
  await waitFor(() => expect(textState()).toHaveTextContent('error'));
  expect(screen.getByRole('button', { name: 'Page 2: Pear' })).toBeInTheDocument();

  view.update({ ...props, searchQuery: 'pea' });
  await waitFor(() => expect(textState()).toHaveTextContent('ready'));
  expect(screen.getByRole('button', { name: 'Page 1: pea' })).toBeInTheDocument();
});
