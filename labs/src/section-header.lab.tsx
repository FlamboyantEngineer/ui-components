import { type CSSProperties, useState } from 'react';
import { Card } from '../../src/components/card/card.js';
import {
  HeadingLevelContext,
  Section,
  SectionHeader,
} from '../../src/components/section-header/section-header.js';
import { LabSection, mountLab, namesOf, StateMatrix } from './chrome/index.js';
import { SectionHeaderHostCases } from './section-header-host-cases.js';

const headingLevels = { '3': 3, '4': 4, '5': 5, '6': 6 } as const;

/** A section that becomes collapsible on request, as after measuring space or loading preferences. */
function CollapsibleOnDemand() {
  const [isCollapsible, setCollapsible] = useState(false);
  return (
    <div data-lab-demo="collapsible-switch">
      <label>
        <input
          type="checkbox"
          checked={isCollapsible}
          onChange={(event) => setCollapsible(event.target.checked)}
        />{' '}
        Collapsible
      </label>
      <Section title="Delivery notes" isCollapsible={isCollapsible} space="md">
        <label>
          Note <input name="note" />
        </label>
      </Section>
    </div>
  );
}

const column = (width: number): CSSProperties => ({ width, outline: '1px dotted currentColor' });

function Actions({ disabled = false }: { disabled?: boolean }) {
  return (
    <>
      <button type="button" disabled={disabled}>
        Refresh
      </button>
      <button type="button">Add city</button>
    </>
  );
}

function Interactive() {
  const [count, setCount] = useState(3);
  const [busy, setBusy] = useState(false);
  return (
    <div style={column(420)}>
      <Section
        title={`Cities (${count})`}
        description={busy ? null : 'Places to visit this year'}
        headingLevel={3}
        data-lab-section-header="interactive"
        actions={
          <>
            <button type="button" onClick={() => setCount((value) => value + 1)}>
              Add city
            </button>
            <button type="button" aria-pressed={busy} onClick={() => setBusy((value) => !value)}>
              Hide description
            </button>
          </>
        }
      >
        <label>
          Notes <input defaultValue="Lisbon in spring" />
        </label>
      </Section>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Parts"
      description="Title only, with a description, with actions and with both, at 420px and in a narrow 220px column."
    >
      <StateMatrix
        axes={{
          parts: ['title', 'description', 'actions', 'description and actions'],
          width: ['420', '220'],
        }}
        render={({ parts, width }) => (
          <div style={column(Number(width))}>
            <SectionHeader
              title="Orchard"
              description={
                parts.includes('description') ? 'Apples, pears and plums in rows' : undefined
              }
              actions={parts.includes('actions') ? <Actions /> : undefined}
              data-lab-section-header={`${parts} ${width}`}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Heading levels"
      description="The same header at each heading level; the presentation does not change."
    >
      <StateMatrix
        axes={{ headingLevel: namesOf(headingLevels), column: ['320px'] }}
        render={({ headingLevel }) => (
          <div style={column(320)}>
            <SectionHeader
              title={`Level ${headingLevel}`}
              description="Supporting text"
              headingLevel={headingLevels[headingLevel]}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Sections"
      description="Sections named by their title, with xs, md, 2xl and 3xl spacing before the content; Every spacing below shows the whole scale."
    >
      <StateMatrix
        axes={{ space: ['xs', 'md', '2xl', '3xl'], column: ['260px'] }}
        render={({ space }) => (
          <div style={column(260)}>
            <Section
              title={`Meadow, ${space} gap`}
              description="Grasses and wild flowers"
              actions={<Actions disabled />}
              space={space}
            >
              <p style={{ margin: 0 }}>Clover, poppies and cornflowers.</p>
            </Section>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Framed sections"
      description="A framed section is a Card given the same title, description, actions and heading level: matching heading typography and a region named by the title, at 420px and 220px. Card actions occupy their own row; section actions sit beside the text when space allows."
    >
      <StateMatrix
        axes={{ frame: ['section', 'card'], width: ['420', '220'] }}
        render={({ frame, width }) => {
          const props = {
            title: `Harbour, ${frame} ${width}`,
            description: 'Boats moored along the quay',
            actions: <Actions />,
            headingLevel: 3 as const,
            'data-lab-frame': `${frame} ${width}`,
          };
          return (
            <div style={column(Number(width))}>
              {frame === 'card' ? (
                <Card {...props}>
                  <p style={{ margin: 0 }}>Ferries leave every hour.</p>
                </Card>
              ) : (
                <Section {...props}>
                  <p style={{ margin: 0 }}>Ferries leave every hour.</p>
                </Section>
              )}
            </div>
          );
        }}
      />
    </LabSection>
    <LabSection
      title="Nested levels"
      description="Sections, headers and a card nested without heading levels step down one level each, from a host level of 1."
    >
      <div style={column(420)} data-lab-nested>
        <HeadingLevelContext value={1}>
          <Section title="Garden" space="md">
            <Section title="Orchard" space="md">
              <SectionHeader title="Apples" description="Twelve trees" />
              <Card title="Pears" density="compact">
                <SectionHeader title="Conference" />
              </Card>
            </Section>
          </Section>
        </HeadingLevelContext>
      </div>
    </LabSection>
    <LabSection
      title="Collapsible sections"
      description="The title toggles the content; the description and actions stay outside the trigger. Expanded and collapsed, at 420px and 220px."
    >
      <StateMatrix
        axes={{ state: ['expanded', 'collapsed'], width: ['420', '220'] }}
        render={({ state, width }) => (
          <div style={column(Number(width))}>
            <Section
              title={`Vineyard, ${state} ${width}`}
              description="Rows of grapes on the hill"
              actions={<Actions />}
              isCollapsible
              defaultExpanded={state === 'expanded'}
              space="md"
              data-lab-collapsible={`${state} ${width}`}
            >
              <p style={{ margin: 0 }}>Merlot, Syrah and Grenache.</p>
            </Section>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Collapsible on demand"
      description="Type a note, then turn collapsible on and off: the note stays, and the title becomes a toggle only while collapsible."
    >
      <CollapsibleOnDemand />
    </LabSection>
    <LabSection
      title="Mounted lifecycle"
      description="Changing the title, description and actions keeps the section's content and name reference."
    >
      <Interactive />
    </LabSection>
    <SectionHeaderHostCases />
  </>,
);
