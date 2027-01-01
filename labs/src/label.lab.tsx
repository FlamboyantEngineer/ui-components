import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Label } from '../../src/components/label/label.js';
import { InfoGlyph, MoreGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';

const sizes = ['sm', 'md', 'lg'] as const;
const longText = 'A considerably longer label that wraps or truncates in a narrow column';

const syncStates = ['Synced 2 minutes ago', 'Syncing…', 'Sync failed, retrying'];
const liveModes = { off: undefined, polite: 'polite', assertive: 'assertive' } as const;

/** A status label the reader changes, announced or not by its live mode. */
function LiveStatus({ mode }: { mode: keyof typeof liveModes }) {
  const [step, setStep] = useState(0);
  return (
    <div data-lab-live={mode}>
      <Label icon={InfoGlyph} label={syncStates[step % syncStates.length]} live={liveModes[mode]} />{' '}
      <Button size="sm" onPress={() => setStep((value) => value + 1)}>
        {`Change the ${mode} status`}
      </Button>
    </div>
  );
}

mountLab(
  <>
    <LabSection title="Sizes" description="Icon box and gap for each size.">
      <StateMatrix
        axes={{ icon: ['glyph', 'custom node'], size: sizes }}
        render={({ icon, size }) => (
          <Label
            size={size}
            label="Settings"
            icon={
              icon === 'glyph' ? (
                MoreGlyph
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                  <rect x="5" y="5" width="14" height="14" rx="3" />
                </svg>
              )
            }
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Optional parts"
      description="The icon and the text are both optional: an icon before text, text alone, or an icon alone that its host names."
    >
      <StateMatrix
        axes={{ parts: ['icon and text', 'text only', 'icon only'], size: sizes }}
        render={({ parts, size }) => (
          <Label
            size={size}
            icon={parts === 'text only' ? undefined : InfoGlyph}
            label={parts === 'icon only' ? undefined : 'Details'}
          />
        )}
      />
    </LabSection>
    <LabSection
      title="Options"
      description="Each option in a 180px column. Hide label keeps only the icon; hidden removes the whole label; live announces changes."
    >
      <StateMatrix
        axes={{
          option: ['default', 'truncate', 'grow', 'hide label', 'collapsible', 'live', 'hidden'],
          size: sizes,
        }}
        render={({ option, size }) => (
          <div data-lab-column="180" style={{ width: 180 }}>
            <Label
              icon={InfoGlyph}
              size={size}
              label={longText}
              truncate={option === 'truncate'}
              grow={option === 'grow'}
              hideLabel={option === 'hide label'}
              isCollapsible={option === 'collapsible'}
              live={option === 'live' ? 'polite' : undefined}
              hidden={option === 'hidden'}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Collapsible"
      description="A collapsible label in columns of each width, alone and in a row beside other content: its text hides when its own room is under 8rem."
    >
      <StateMatrix
        axes={{ placement: ['alone', 'in a row'], room: ['96px', '160px', '320px'] }}
        render={({ placement, room }) => (
          <div style={{ width: room, display: placement === 'in a row' ? 'flex' : 'block' }}>
            <Label icon={InfoGlyph} label="Collapsible settings" isCollapsible />
            {placement === 'in a row' ? <span aria-hidden>⋯</span> : null}
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Busy and text styles"
      description="isBusy turns the spinner in the icon's place at each size; variant muted and overline give secondary text and the title of a run of rows."
    >
      <StateMatrix
        axes={{ size: ['sm', 'md', 'lg'] as const }}
        render={({ size }) => (
          <Label icon={InfoGlyph} label="Saving the draft" size={size} isBusy />
        )}
      />
      <div data-lab-demo="text-styles" style={{ display: 'grid', gap: 8, marginBlockStart: 16 }}>
        <Label label="Recent files" variant="overline" />
        <Label icon={InfoGlyph} label="Notes for the week" />
        <Label label="Edited two hours ago" variant="muted" />
      </div>
    </LabSection>
    <LabSection
      title="Live announcements"
      description="Press a button (with the pointer, or Tab to it and press Enter) to change the status beside it. With a screen reader running, the off label stays quiet, polite waits for a pause and assertive interrupts; the label's aria-live carries the mode."
    >
      <StateMatrix
        axes={{ live: ['off', 'polite', 'assertive'] as const }}
        render={({ live }) => <LiveStatus mode={live} />}
      />
    </LabSection>
  </>,
);
