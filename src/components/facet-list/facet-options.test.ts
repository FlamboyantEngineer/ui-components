import { describe, expect, it } from 'vitest';
import { type FacetListOption, facetPageSize, listFacetOptions } from './facet-options.js';

const options: FacetListOption[] = ['Lisbon', 'Oslo', 'Lima', 'Hanoi', 'Cork', 'Perth'].map(
  (label) => ({ value: label.toLowerCase(), label }),
);

const labels = (result: ReturnType<typeof listFacetOptions>) =>
  result.shown.map((option) => option.label);

describe('listFacetOptions', () => {
  const base = { options, query: '', firstValues: null, limit: 3, pages: 0 };

  it('UIC-FACET-LIST-1.4 folds past the limit until a page is revealed', () => {
    expect(labels(listFacetOptions(base))).toEqual(['Lisbon', 'Oslo', 'Lima']);
    expect(listFacetOptions(base)).toMatchObject({ matchCount: 6, nextCount: 3 });
    expect(labels(listFacetOptions({ ...base, pages: 1 }))).toHaveLength(6);
    expect(listFacetOptions({ ...base, limit: 10 }).nextCount).toBe(0);
  });

  it('UIC-FACET-LIST-1.4 folds a long list without reading or sorting its unselected values', () => {
    let valueReads = 0;
    const options = Array.from({ length: 1000 }, (_, index) => ({
      label: String(index),
      get value() {
        valueReads += 1;
        return String(index);
      },
    }));
    const result = listFacetOptions({ ...base, options, firstValues: [] });
    expect(labels(result)).toEqual(['0', '1', '2']);
    expect(result.matchCount).toBe(1000);
    expect(valueReads).toBe(0);
  });

  it('UIC-FACET-LIST-1.3 UIC-FACET-LIST-1.4 reveals a page of options or matches at a time', () => {
    const options = Array.from({ length: 450 }, (_, index) => ({
      value: String(index),
      label: `Value ${index}`,
    }));
    const revealed = listFacetOptions({ ...base, options, pages: 2 });
    expect(revealed.shown).toHaveLength(3 + 2 * facetPageSize);
    expect(revealed).toMatchObject({ matchCount: 450, nextCount: facetPageSize });
    const last = listFacetOptions({ ...base, options, pages: 5 });
    expect(last).toMatchObject({ matchCount: 450, nextCount: 0 });
    const searched = listFacetOptions({ ...base, options, query: 'value' });
    expect(searched.shown).toHaveLength(facetPageSize);
    expect(searched).toMatchObject({ matchCount: 450, nextCount: facetPageSize });
  });

  it('UIC-FACET-LIST-1.3 shows every match of a query, ignoring case', () => {
    const result = listFacetOptions({ ...base, query: ' LI ' });
    expect(labels(result)).toEqual(['Lisbon', 'Lima']);
    expect(result.matchCount).toBe(2);
    expect(labels(listFacetOptions({ ...base, query: 'o' }))).toEqual([
      'Lisbon',
      'Oslo',
      'Hanoi',
      'Cork',
    ]);
    expect(listFacetOptions({ ...base, query: 'zz' }).matchCount).toBe(0);
  });

  it('UIC-FACET-LIST-1.3 matches values whatever their composition and case', () => {
    const spelled = [
      { value: 'quebec', label: 'Que\u0301bec' },
      { value: 'strasse', label: 'Hauptstraße' },
    ];
    const search = (query: string) =>
      labels(listFacetOptions({ ...base, options: spelled, query }));
    expect(search('QUÉBEC')).toEqual(['Que\u0301bec']);
    expect(search('STRAẞE')).toEqual(['Hauptstraße']);
  });

  it('UIC-FACET-LIST-1.3 finds every word of a query in any order, ignoring accents', () => {
    const cities = ['Málaga', 'New York', 'São Paulo', 'York New Town'];
    const options = cities.map((label) => ({ value: label, label }));
    const search = (query: string) => labels(listFacetOptions({ ...base, options, query }));
    expect(search('malaga')).toEqual(['Málaga']);
    expect(search('new  york')).toEqual(['New York', 'York New Town']);
  });

  it('UIC-FACET-LIST-1.5 lists the first values first, in option order', () => {
    expect(labels(listFacetOptions({ ...base, firstValues: ['perth', 'oslo'] }))).toEqual([
      'Oslo',
      'Perth',
      'Lisbon',
    ]);
  });
});
