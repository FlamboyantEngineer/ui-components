import { act, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { stubSizes } from '../../../test/element-size.js';
import { htmlElement } from '../../../test/elements.js';
import { recordResizes } from '../../../test/observers.js';
import { Table } from './table.js';
import type { TableColumn } from './table-rows.js';

interface Item {
  id: string;
  name: string;
}

const items = (count: number): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, name: `Item ${index}` }));
const columns: TableColumn<Item>[] = [{ id: 'name', header: 'Name', isRowHeader: true }];

/** A scroll area 200 pixels tall over rows of 40 pixels, under a header of 40. */
function stubLog() {
  stubSizes({
    '.ui-table__scroll': {
      clientHeight: 200,
      scrollHeight: (element) => 40 * (element.querySelectorAll('[role="row"]').length || 1),
    },
  });
  return recordResizes();
}

const log = (count: number) => (
  <Table aria-label="Log" rows={items(count)} columns={columns} stickToBottom />
);

function scrollTo(scroller: HTMLElement, top: number) {
  scroller.scrollTop = top;
  scroller.dispatchEvent(new Event('scroll'));
}

it('UIC-TABLE-7.7 starts at the last row and follows added rows while the reader is at the end', () => {
  const resizes = stubLog();
  const { container, rerender } = render(log(10));
  const scroller = htmlElement(container.querySelector('.ui-table__scroll'));
  // A browser reports each observed element's size once it is watched.
  act(() => resizes.report());
  expect(scroller.scrollTop).toBe(440);
  rerender(log(12));
  act(() => resizes.report());
  expect(scroller.scrollTop).toBe(520);
});

it('UIC-TABLE-7.7 stops following once the reader scrolls up, and follows again at the end', () => {
  const resizes = stubLog();
  const { container, rerender } = render(log(10));
  const scroller = htmlElement(container.querySelector('.ui-table__scroll'));
  act(() => resizes.report());
  scrollTo(scroller, 100);
  rerender(log(12));
  act(() => resizes.report());
  expect(scroller.scrollTop).toBe(100);
  scrollTo(scroller, 320);
  rerender(log(14));
  act(() => resizes.report());
  expect(scroller.scrollTop).toBe(600);
});

it('UIC-TABLE-7.7 starts at the top by default and on a table shown by pages', () => {
  const resizes = stubLog();
  const { container } = render(
    <>
      <Table aria-label="Plain" rows={items(10)} columns={columns} />
      <Table
        aria-label="Paged"
        rows={items(10)}
        columns={columns}
        pagination={{ pageSize: 5 }}
        stickToBottom
      />
    </>,
  );
  act(() => resizes.report());
  for (const scroller of container.querySelectorAll('.ui-table__scroll'))
    expect(htmlElement(scroller).scrollTop).toBe(0);
});
