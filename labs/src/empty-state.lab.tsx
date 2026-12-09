import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import {
  EmptyState,
  type EmptyStateVariant,
} from '../../src/components/empty-state/empty-state.js';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '../../src/components/empty-state/index.js';
import { Section } from '../../src/components/section-header/section-header.js';
import { SearchGlyph, WarningGlyph } from '../../src/core/glyphs.js';
import { Glyph } from '../../src/core/provider.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const variants: EmptyStateVariant[] = ['empty', 'loading', 'error'];
const copy: Record<EmptyStateVariant, { title: string; description: string }> = {
  empty: { title: 'No cities yet', description: 'Add a city to see it here.' },
  loading: { title: 'Loading cities', description: 'Fetching the latest list…' },
  error: { title: 'Unable to load cities', description: 'Check your connection and try again.' },
};

function ReloadDemo() {
  const [phase, setPhase] = useState<'loading' | 'empty' | 'list'>('empty');
  return (
    <div data-lab-demo="reload">
      <p>
        <Button size="sm" data-lab-action="reload" onPress={() => setPhase('loading')}>
          Reload
        </Button>{' '}
        <Button
          size="sm"
          data-lab-action="finish"
          isDisabled={phase !== 'loading'}
          onPress={() => setPhase('list')}
        >
          Finish loading
        </Button>{' '}
        <Button size="sm" variant="tertiary" onPress={() => setPhase('empty')}>
          Clear
        </Button>
      </p>
      {phase === 'list' ? (
        <ul data-lab-output="list">
          <li>Lisbon</li>
          <li>Oslo</li>
          <li>Nairobi</li>
        </ul>
      ) : (
        <EmptyState
          headingLevel={2}
          variant={phase === 'loading' ? 'loading' : 'empty'}
          title={phase === 'loading' ? undefined : 'No cities'}
          description={phase === 'loading' ? 'Loading cities…' : 'Press Reload to fetch them.'}
        />
      )}
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Variants and sizes"
      description="Each variant with a heading, at the default and the small size."
    >
      <StateMatrix
        axes={{ variant: variants, size: ['md', 'sm'] }}
        render={({ variant, size }) => (
          <div style={{ width: 280 }}>
            <EmptyState
              variant={variant}
              size={size}
              title={copy[variant].title}
              description={copy[variant].description}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection title="Without a heading" description="The description alone, in each variant.">
      <StateMatrix
        axes={{ variant: variants, size: ['md', 'sm'] }}
        render={({ variant, size }) => (
          <div style={{ width: 280 }}>
            <EmptyState variant={variant} size={size} description={copy[variant].description} />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Illustration and actions"
      description="A decorative glyph over the text and calls to action under it; loading draws its spinner in place of the glyph."
    >
      <StateMatrix
        axes={{ variant: variants, size: ['md', 'sm'] }}
        render={({ variant, size }) => (
          <div style={{ width: 280 }}>
            <EmptyState
              variant={variant}
              size={size}
              icon={variant === 'error' ? WarningGlyph : SearchGlyph}
              title={copy[variant].title}
              description={copy[variant].description}
              actions={
                variant === 'loading' ? null : (
                  <>
                    <Button size="sm" variant="primary">
                      {variant === 'error' ? 'Try again' : 'Add city'}
                    </Button>
                    <Button size="sm" variant="tertiary">
                      Learn more
                    </Button>
                  </>
                )
              }
            />
          </div>
        )}
        caption="With illustration and actions"
      />
    </LabSection>
    <LabSection title="Composed notice">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Glyph icon={SearchGlyph} />
          </EmptyMedia>
          <EmptyTitle>No matching cities</EmptyTitle>
          <EmptyDescription>Clear your filters to see all cities.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm">Clear filters</Button>
        </EmptyContent>
      </Empty>
    </LabSection>
    <LabSection
      title="Loading then content"
      description="Reload shows the loading notice in place of the list; Finish loading replaces the notice with the content."
    >
      <ReloadDemo />
    </LabSection>
    <LabSection
      title="Inside sections"
      description="Without headingLevel the notice's heading sits one level below the section that holds it: h5 inside a section nested in another."
    >
      <Section title="Regions">
        <Section title="Towns">
          <EmptyState title="No towns" description="Add a town to this region." />
        </Section>
      </Section>
    </LabSection>
  </>,
);
