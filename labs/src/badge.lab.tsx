import { useState } from 'react';
import { Badge } from '../../src/components/badge/badge.js';
import { Button } from '../../src/components/button/button.js';
import {
  CheckGlyph,
  ChevronDownGlyph,
  InfoGlyph,
  MoreGlyph,
  UsersGlyph,
} from '../../src/core/glyphs.js';
import type { Tone } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import { formatCount, normalizeCount } from '../../src/utils/index.js';
import { BadgeStatusLightCases } from './badge-status-light-cases.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabHelperCalls } from './lab-helper-calls.js';

const tones: Tone[] = ['neutral', 'info', 'success', 'warning', 'danger'];
const sizes = ['sm', 'md', 'lg'] as const;
const labels: Record<Tone, string> = {
  neutral: 'Seasonal',
  info: 'New',
  success: 'In stock',
  warning: 'Low stock',
  danger: 'Sold out',
};

function OverlayDemo() {
  const [unread, setUnread] = useState(12);
  return (
    <div>
      <span
        data-lab-overlay-host="messages"
        style={{ position: 'relative', display: 'inline-flex' }}
      >
        <Button
          icon={InfoGlyph}
          label={`Messages, ${unread} unread`}
          variant="secondary"
          onPress={() => setUnread((value) => value + 1)}
        />
        <Badge
          variant="solid"
          count={unread}
          max={9}
          tone="danger"
          size="sm"
          placement="overlay"
          aria-hidden
        />
      </span>{' '}
      <span
        data-lab-overlay-host="mentions"
        style={{ position: 'relative', display: 'inline-flex' }}
      >
        <Button icon={MoreGlyph} label="Mentions, 3 new" variant="secondary" />
        <Badge variant="solid" count={3} tone="info" size="sm" placement="overlay" aria-hidden />
      </span>
      <p>
        Press the first button to add a message. Unread: <output>{unread}</output>
      </p>
    </div>
  );
}

function ZeroDemo() {
  const [unread, setUnread] = useState(2);
  return (
    <div data-lab-demo="zero">
      <span data-lab-overlay-host="inbox" style={{ position: 'relative', display: 'inline-flex' }}>
        <Button
          icon={CheckGlyph}
          label={`Mark one read, ${unread} unread`}
          variant="secondary"
          onPress={() => setUnread((value) => Math.max(0, value - 1))}
        />
        <Badge
          variant="solid"
          count={unread}
          showZero={false}
          tone="danger"
          size="sm"
          placement="overlay"
          aria-hidden
        />
      </span>{' '}
      <span data-lab-overlay-host="dot" style={{ position: 'relative', display: 'inline-flex' }}>
        <Button icon={UsersGlyph} label="Team, new activity" variant="secondary" />
        <Badge variant="dot" tone="success" placement="overlay" aria-label="New activity" />
      </span>
      <p>
        The count hides at zero; the dot marks news without a number. Unread:{' '}
        <output data-lab-output="unread">{unread}</output>
      </p>
    </div>
  );
}

/** The page's first badge, on a screen the reader can close. */
function ClosedScreenDemo() {
  const [isOpen, setOpen] = useState(true);
  return (
    <div data-lab-demo="closed-screen">
      <Button variant="secondary" onPress={() => setOpen((open) => !open)}>
        {isOpen ? 'Close screen' : 'Open screen'}
      </Button>
      {isOpen ? (
        <p data-lab-screen>
          Harvest plan <Badge tone="info">Draft</Badge>
        </p>
      ) : null}
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Closing a screen"
      description="Badges share one observer for the page; a closed screen leaves nothing behind in it."
    >
      <ClosedScreenDemo />
    </LabSection>
    <BadgeStatusLightCases />
    <LabSection
      title="Variants, tones and sizes"
      description="Subtle pills, solid tokens and status dots in every tone and size."
    >
      <StateMatrix
        axes={{
          variant: ['subtle', 'solid', 'outline', 'ghost', 'link', 'status'],
          tone: tones,
          size: sizes,
        }}
        render={({ variant, tone, size }) => (
          <Badge variant={variant} tone={tone} size={size}>
            {labels[tone]}
          </Badge>
        )}
      />
    </LabSection>
    <LabSection
      title="Counts"
      description="Exact, capped, partial and labelled counts. Capped counts keep the full value for assistive technology."
    >
      <StateMatrix
        axes={{ count: ['exact', 'capped', 'more', 'zero', 'labelled'], size: sizes }}
        render={({ count, size }) =>
          count === 'exact' ? (
            <Badge count={7} size={size} />
          ) : count === 'capped' ? (
            <Badge count={12} max={9} size={size} tone="danger" />
          ) : count === 'more' ? (
            <Badge count={20} more size={size} tone="info" />
          ) : count === 'zero' ? (
            <Badge count={0} size={size} />
          ) : (
            <Badge count={120} size={size} aria-label="120 matching files" />
          )
        }
      />
      <StateMatrix
        axes={{ tone: tones, size: sizes }}
        render={({ tone, size }) => <Badge count={128} max={99} tone={tone} size={size} />}
      />
    </LabSection>
    <LabSection
      title="Count appearances"
      description="Quiet subtle counts and vibrant solid counts share geometry in selected, disabled and RTL parents."
    >
      <StateMatrix
        axes={{ variant: ['subtle', 'solid'], count: ['0', '7', '12', '128'] }}
        render={({ variant, count }) => (
          <div data-lab-count-appearance={variant} style={{ display: 'flex', gap: 8 }}>
            <Badge
              count={Number(count)}
              max={count === '128' ? 100 : 9}
              variant={variant}
              size="sm"
            />
            <Button isSelected>
              <Badge
                count={Number(count)}
                max={count === '128' ? 100 : 9}
                variant={variant}
                size="sm"
              />
            </Button>
            <Button isDisabled>
              <Badge
                count={Number(count)}
                max={count === '128' ? 100 : 9}
                variant={variant}
                size="sm"
              />
            </Button>
            <span dir="rtl">
              <Badge
                count={Number(count)}
                max={count === '128' ? 100 : 9}
                variant={variant}
                size="sm"
              />
            </span>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Options"
      description="Bare badges drop the pill; quiet statuses keep their text without a live region; a muted dot softens only the dot."
    >
      <StateMatrix
        axes={{ option: ['default', 'bare', 'quiet status', 'muted dot'], tone: tones }}
        render={({ option, tone }) => (
          <Badge
            variant={option === 'default' || option === 'bare' ? 'subtle' : 'status'}
            tone={tone}
            bare={option === 'bare'}
            announce={option === 'quiet status' || option === 'muted dot' ? false : undefined}
            mutedDot={option === 'muted dot'}
          >
            {labels[tone]}
          </Badge>
        )}
      />
    </LabSection>
    <LabSection
      title="Narrow room"
      description="Each badge in a column of the given width. A badge cuts its label with an ellipsis, then becomes a dot of its tone once even the first letter and the ellipsis no longer fit; rest the pointer on a cut label to read it whole. Without grapheme segmentation, the first Unicode code point determines the threshold. With overflow truncate it keeps cutting the text, and with overflow wrap a long status sentence wraps onto more lines."
    >
      <StateMatrix
        axes={{
          overflow: ['dot', 'truncate', 'wrap'] as const,
          room: ['120px', '48px', '28px', '12px'],
        }}
        render={({ overflow, room }) => (
          <div data-lab-room={room} style={{ display: 'flex', width: room, overflow: 'hidden' }}>
            <Badge tone="success" overflow={overflow}>
              {overflow === 'wrap' ? 'Approved by the review board' : 'Approved'}
            </Badge>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Icons and dots"
      description="Leading and trailing icons beside a label, and dot markers with no text in every tone and size."
    >
      <StateMatrix
        axes={{ icon: ['start', 'end', 'both', 'status and start'], tone: tones }}
        render={({ icon, tone }) => (
          <Badge
            variant={icon === 'status and start' ? 'status' : 'subtle'}
            announce={false}
            tone={tone}
            startIcon={icon === 'end' ? undefined : CheckGlyph}
            endIcon={icon === 'end' || icon === 'both' ? ChevronDownGlyph : undefined}
          >
            {labels[tone]}
          </Badge>
        )}
      />
      <StateMatrix
        axes={{ dot: tones, size: sizes }}
        render={({ dot, size }) => (
          <Badge variant="dot" tone={dot} size={size} aria-label={`${labels[dot]} marker`} />
        )}
      />
    </LabSection>
    <LabSection
      title="Overlay counts"
      description="Counts pinned to the upper trailing corner of a positioned host, without resizing it."
    >
      <OverlayDemo />
    </LabSection>
    <LabSection
      title="Locale digits"
      description="Counts take the provider locale's digits and grouping."
    >
      <StateMatrix
        axes={{ locale: ['en-US', 'fr-FR', 'ar-EG'] }}
        render={({ locale }) => (
          <UiProvider locale={locale}>
            <Badge count={12_345} /> <Badge count={120} max={99} tone="danger" />
          </UiProvider>
        )}
      />
    </LabSection>
    <LabSection
      title="Hidden zero and dot markers"
      description="Press the first button to read messages: its count disappears at zero. The second host carries a labelled dot."
    >
      <ZeroDemo />
    </LabSection>
    <LabSection
      title="Counts for hosts"
      description="normalizeCount and formatCount give a text-only count the badge's rule."
    >
      <LabHelperCalls
        calls={[
          ['normalizeCount(4.7)', String(normalizeCount(4.7))],
          ['normalizeCount(-2)', String(normalizeCount(-2))],
          ["formatCount(128, 'en-US', { max: 99 })", formatCount(128, 'en-US', { max: 99 })],
          ["formatCount(12, 'en-US', { more: true })", formatCount(12, 'en-US', { more: true })],
          ["formatCount(12345, 'fr-FR')", formatCount(12_345, 'fr-FR')],
        ]}
      />
    </LabSection>
  </>,
);
