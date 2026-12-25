import { describe, expect, it } from 'vitest';
import { testSections } from '../../../test/settings-fixtures.js';
import { groupPageSettings, searchSettings } from './settings-search.js';

const renderNothing = () => null;

function found(query: string) {
  return searchSettings(testSections, query).groups.map((group) => ({
    heading: group.heading.join(' / '),
    ids: group.settings.map((setting) => setting.id),
  }));
}

describe('searchSettings', () => {
  it('UIC-SETTINGS-DIALOG-2.1 matches a label, description, keyword, group or section path', () => {
    expect(found('reduce')).toEqual([{ heading: 'Display / Motion', ids: ['motion'] }]);
    expect(found('animations')).toEqual([{ heading: 'Display / Motion', ids: ['motion'] }]);
    expect(found('WIFI')).toEqual([{ heading: 'Network', ids: ['wifi'] }]);
    expect(found('radios')).toEqual([{ heading: 'Network / Radios', ids: ['bluetooth'] }]);
    expect(found('network')).toEqual([
      { heading: 'Network', ids: ['wifi'] },
      { heading: 'Network / Radios', ids: ['bluetooth'] },
    ]);
  });

  it('UIC-SETTINGS-DIALOG-2.1 UIC-TEXT-MATCH-1.6 finds settings without their accents', () => {
    const sections = [
      {
        id: 'general',
        label: 'Général',
        settings: [{ id: 'network', label: 'Réseau', render: renderNothing }],
      },
    ];
    for (const query of ['reseau', 'réseau', 'general RESEAU']) {
      expect([...searchSettings(sections, query).sectionKeys]).toEqual(['general']);
    }
  });

  it('UIC-SETTINGS-DIALOG-2.1 needs every term and finds nothing for a blank query', () => {
    expect(found('display motion')).toEqual([{ heading: 'Display / Motion', ids: ['motion'] }]);
    expect(found('display wifi')).toEqual([]);
    expect(found('   ')).toEqual([]);
    expect([...searchSettings(testSections, 'name').sectionKeys]).toEqual(['about']);
  });
});

describe('groupPageSettings', () => {
  it('UIC-SETTINGS-DIALOG-1.3 puts ungrouped settings first, then each group in first-seen order', () => {
    const groups = groupPageSettings([
      { id: 'a', label: 'A', group: 'Later', render: renderNothing },
      { id: 'b', label: 'B', render: renderNothing },
      { id: 'c', label: 'C', group: 'Last', render: renderNothing },
      { id: 'd', label: 'D', group: 'Later', render: renderNothing },
    ]);
    expect(
      groups.map((group) => [group.name, group.settings.map((setting) => setting.id)]),
    ).toEqual([
      ['', ['b']],
      ['Later', ['a', 'd']],
      ['Last', ['c']],
    ]);
  });
});
