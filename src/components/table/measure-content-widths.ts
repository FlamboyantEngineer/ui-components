import { createRecord } from '../../utils/create-record.js';

/** Copies a cell without the live track width or virtual position. */
function copyCell(source: HTMLElement, tag: 'th' | 'td'): HTMLTableCellElement {
  const cell = source.ownerDocument.createElement(tag);
  for (const attribute of source.attributes) {
    if (!['id', 'style', 'role'].includes(attribute.name))
      cell.setAttribute(attribute.name, attribute.value);
  }
  for (const child of source.childNodes) cell.append(child.cloneNode(true));
  for (const child of cell.querySelectorAll('[id]')) child.removeAttribute('id');
  // Virtualized cell hooks may use flex layout; fit those cells without changing that layout.
  Object.assign(cell.style, {
    width: 'max-content',
    minWidth: '0',
    maxWidth: 'none',
    height: 'auto',
  });
  return cell;
}

interface RowOptions {
  grid: HTMLElement;
  /** The measured columns: only their cells are copied. */
  wanted: ReadonlySet<string>;
  tag: 'th' | 'td';
  className?: string;
}

function appendRow(
  section: HTMLTableSectionElement,
  cells: Iterable<HTMLElement>,
  options: RowOptions,
): void {
  const row = section.insertRow();
  row.className = options.className ?? '';
  for (const cell of cells) {
    if (
      !options.wanted.has(cell.dataset['column'] ?? '') ||
      cell.closest('.ui-table__grid') !== options.grid ||
      cell.parentElement?.closest('td, th, .ui-table__column, .ui-table__cell') ||
      cell.classList.contains('ui-table__column-group')
    )
      continue;
    row.append(copyCell(cell, options.tag));
  }
}

/**
 * An empty table that lays its cells out as the grid does. Native table layout also measures the
 * cells rendered as positioned elements by virtualization.
 */
function createMeasurementTable(grid: HTMLElement): HTMLTableElement {
  const table = grid.ownerDocument.createElement('table');
  table.className = grid.className;
  table.setAttribute('aria-hidden', 'true');
  table.inert = true;
  Object.assign(table.style, {
    position: 'absolute',
    visibility: 'hidden',
    width: 'max-content',
    minWidth: '0',
    maxWidth: 'none',
    height: 'auto',
    tableLayout: 'auto',
  });
  return table;
}

function copyHeader(grid: HTMLElement, wanted: ReadonlySet<string>): HTMLTableElement {
  const table = createMeasurementTable(grid);
  const source = grid.querySelector<HTMLElement>('.ui-table__header, thead');
  const header = table.createTHead();
  header.className = source?.className ?? '';
  if (source)
    appendRow(header, source.querySelectorAll<HTMLElement>('.ui-table__column, th'), {
      grid,
      wanted,
      tag: 'th',
    });
  return table;
}

/** A row in a table of its own, whose columns are as wide as this row's cells need. */
function copyRow(
  grid: HTMLElement,
  row: HTMLElement,
  wanted: ReadonlySet<string>,
): HTMLTableElement {
  const table = createMeasurementTable(grid);
  const body = table.createTBody();
  body.className = grid.querySelector('.ui-table__body, tbody')?.className ?? '';
  appendRow(body, row.querySelectorAll<HTMLElement>('.ui-table__cell, td, th'), {
    grid,
    wanted,
    tag: 'td',
    className: row.className,
  });
  return table;
}

/** The grid's own data rows: no group, detail, state or action row, and no row of a nested grid. */
function findRows(grid: HTMLElement): HTMLElement[] {
  return [...grid.querySelectorAll<HTMLElement>('.ui-table__row, tbody > tr')].filter(
    (row) =>
      row.closest('.ui-table__grid') === grid &&
      !row.parentElement?.closest('td, th, .ui-table__cell') &&
      !row.matches(
        '.ui-table__group-row, .ui-table__detail-row, .ui-table__state-row, .ui-table__action-row',
      ),
  );
}

/** A layout length the scale of the measurement is read from: exact, unlike a rounded `offsetWidth`. */
const probeLength = 1000;

/**
 * Viewport pixels per layout pixel where the measurement table sits, through every ancestor
 * `transform` scale and CSS `zoom`: a hidden element of a known layout width, measured on screen.
 */
function measureScale(parent: HTMLElement): number {
  const probe = parent.ownerDocument.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, {
    position: 'absolute',
    visibility: 'hidden',
    width: `${probeLength}px`,
    height: '0',
    padding: '0',
    border: '0',
  });
  parent.append(probe);
  const scale = probe.getBoundingClientRect().width / probeLength;
  probe.remove();
  return scale > 0 ? scale : 1;
}

type Widths = Readonly<Record<string, number>>;

/** The widths each drawn row needs, kept until its content or the layout around it changes. */
export type MeasuredRows = WeakMap<Node, Widths>;

function readWidths(table: HTMLTableElement, wanted: ReadonlySet<string>, scale: number): Widths {
  const widths = createRecord<number>();
  for (const cell of table.querySelectorAll<HTMLElement>(
    ':scope > thead > tr > [data-column], :scope > tbody > tr > [data-column]',
  )) {
    const id = cell.dataset.column;
    if (!id || !wanted.has(id) || cell.closest('.ui-table__grid') !== table) continue;
    // Rounded up to whole layout pixels; a scaled rect's float error is no reason to add one.
    const width = Math.ceil(cell.getBoundingClientRect().width / scale - 0.001);
    if (width > 0) widths[id] = Math.max(widths[id] ?? 0, width);
  }
  return widths;
}

/**
 * Intrinsic header and rendered-cell widths in the containing page's typography and spacing, in
 * layout pixels: the CSS widths that fit the content, whatever an ancestor's scale or zoom. Only
 * the header and the rows not in `measured` are laid out; their widths are added to it.
 */
export function measureContentWidths(
  root: HTMLElement,
  columns: readonly string[],
  measured: MeasuredRows,
): Widths | null {
  const grid = root.querySelector<HTMLElement>('.ui-table__grid');
  if (!grid || grid.getBoundingClientRect().width === 0) return null;
  const parent = grid.parentElement;
  if (!parent) return null;
  const scale = measureScale(parent);
  const wanted = new Set(columns);
  const header = copyHeader(grid, wanted);
  const rows = findRows(grid);
  const copies = new Map(
    rows.filter((row) => !measured.has(row)).map((row) => [row, copyRow(grid, row, wanted)]),
  );
  parent.append(header, ...copies.values());
  try {
    const widths = createRecord<number>();
    for (const [row, copy] of copies) measured.set(row, readWidths(copy, wanted, scale));
    for (const part of [readWidths(header, wanted, scale), ...rows.map((row) => measured.get(row))])
      for (const [id, width] of Object.entries(part ?? {}))
        widths[id] = Math.max(widths[id] ?? 0, width);
    return widths;
  } finally {
    header.remove();
    for (const copy of copies.values()) copy.remove();
  }
}
