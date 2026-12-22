import { Combobox, type ComboboxLoader } from '../../src/components/combobox/combobox.js';

/** 300 places, two in three with a second line. */
const places = Array.from({ length: 300 }, (_, index) => ({
  id: `place-${index + 1}`,
  label: `Place ${index + 1}`,
  description: index % 3 === 0 ? undefined : `Region ${(index % 7) + 1}, by the river`,
}));

const PAGE_SIZE = 50;

/** Fifty places a page, 200 in all. */
const loadPlaces: ComboboxLoader = async (_query, _signal, cursor) => {
  const from = Number(cursor ?? 0);
  const next = from + PAGE_SIZE;
  return {
    items: places.slice(from, next).map(({ id, label }) => ({ id, label })),
    cursor: next < 200 ? String(next) : undefined,
  };
};

export function LongDescribed() {
  return <Combobox aria-label="Described place" defaultItems={places} defaultValue="place-251" />;
}

export function PagesPastHundred() {
  return <Combobox aria-label="Paged place" loadItems={loadPlaces} searchDelay={0} />;
}
