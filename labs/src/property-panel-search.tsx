import { useState } from 'react';
import {
  PropertyCard,
  PropertyGroup,
  PropertyPanel,
  type PropertyPanelLabelLayout,
  PropertySection,
} from '../../src/components/property-panel/property-panel.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { PropertyPanelSearchHostCases } from './property-panel-search-host-cases.js';
import { TextSetting } from './property-text-setting.js';

const widths = { narrow: 300, wide: 440 } as const;

type FrameSettingsProps = Pick<
  Parameters<typeof PropertyPanel>[0],
  'query' | 'onQueryChange' | 'filter' | 'isSearchable'
> & { name: string; layout: PropertyPanelLabelLayout };

function FrameSettings({ name, layout, isSearchable = true, ...search }: FrameSettingsProps) {
  return (
    <PropertyPanel
      isSearchable={isSearchable}
      aria-label={name}
      header={<strong>{name}</strong>}
      searchPlaceholder="Try “paper” or “font”"
      labelLayout={layout}
      {...search}
    >
      <PropertySection title="Page setup">
        <PropertyGroup heading="Paper">
          <TextSetting label="Paper size" value="A4" />
          <TextSetting label="Orientation" value="Portrait" />
        </PropertyGroup>
        <TextSetting label="Margins" value="12" unit="mm" keywords={['Top', 'Bottom']} />
      </PropertySection>
      <PropertySection title="Text styles">
        <PropertyCard name="Heading" summary="Serif 22">
          <TextSetting label="Font" value="Serif" isOverridden />
        </PropertyCard>
        <PropertyCard name="Body" summary="Sans 11">
          <TextSetting label="Font size" value="11" unit="pt" />
        </PropertyCard>
      </PropertySection>
    </PropertyPanel>
  );
}

/** Matches a word that starts with the query, so “or” finds Orientation but not Portrait. */
const wordStart = (text: string, query: string) =>
  text
    .toLocaleLowerCase()
    .split(/\s+/)
    .some((word) => word.startsWith(query.trim().toLocaleLowerCase()));

/** The query lives with the host, which could store it or put it in the address. */
function SharedQuery() {
  const [query, setQuery] = useState('font');
  return (
    <div data-lab-shared style={{ width: widths.wide }}>
      <p>
        <button type="button" onClick={() => setQuery('paper')}>
          Show paper settings
        </button>{' '}
        <output data-lab-output>Query: {query || 'none'}</output>
      </p>
      <FrameSettings
        name="Shared query"
        layout="responsive"
        query={query}
        onQueryChange={setQuery}
      />
    </div>
  );
}

/** Search turned on and off at runtime: the rows stay mounted, so drafts and open sections stay. */
function SearchOnDemand() {
  const [isSearchable, setSearchable] = useState(false);
  return (
    <div data-lab-search-on-demand style={{ width: widths.wide }}>
      <p>
        <button type="button" onClick={() => setSearchable((value) => !value)}>
          {isSearchable ? 'Hide search' : 'Show search'}
        </button>
      </p>
      <FrameSettings name="Frame on demand" layout="responsive" isSearchable={isSearchable} />
    </div>
  );
}

export function PropertyPanelSearchSections() {
  return (
    <>
      <LabSection
        title="Layouts"
        description="A filter panel in each label layout, 300 and 440 pixels wide. Type to filter; Escape or the clear button empties the query."
      >
        <StateMatrix
          axes={{ layout: ['responsive', 'inline'], width: ['narrow', 'wide'] }}
          render={({ layout, width }) => (
            <div data-lab-column={widths[width]} style={{ width: widths[width] }}>
              <FrameSettings name={`Frame ${layout} ${width}`} layout={layout} />
            </div>
          )}
        />
      </LabSection>
      <LabSection
        title="Controlled query and matching"
        description="Left, the host holds the query: the button sets it and the output follows typing. Right, a filter that matches word starts: “or” finds Orientation, not Portrait."
      >
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <SharedQuery />
          <div data-lab-word-start style={{ width: widths.wide }}>
            <FrameSettings name="Word starts" layout="responsive" filter={wordStart} />
          </div>
        </div>
      </LabSection>
      <LabSection
        title="Search on demand"
        description="The button adds or removes the search box. Type a draft in a field first: it stays as typed either way."
      >
        <SearchOnDemand />
      </LabSection>
      <PropertyPanelSearchHostCases />
    </>
  );
}
