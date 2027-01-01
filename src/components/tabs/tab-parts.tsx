'use client';

// The parts inside a tab: its label or name field, its count and its close mark.
import type { MouseEvent, PointerEvent } from 'react';
import { CloseGlyph } from '../../core/glyphs.js';
import type { Tone } from '../../core/props.js';
import { Glyph, useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { useLocale } from '../../primitives/index.js';
import { formatCount } from '../../utils/count.js';
import { Badge, type BadgeCountVariant } from '../badge/badge.js';
import { StatusDot } from '../status-dot/status-dot.js';
import type { TabStatus } from './tab.js';
import { tabsHooks as hooks } from './tab-hooks.js';

interface TabCountProps {
  id: string;
  count: number;
  countMax: number;
  countLabel: string | undefined;
  countVariant: BadgeCountVariant | undefined;
  countTone: Tone | undefined;
}

/** A toned count is a solid badge unless the host names its variant. */
function toCountVariant(variant: BadgeCountVariant | undefined, tone: Tone | undefined) {
  return variant ?? (tone === undefined || tone === 'neutral' ? 'subtle' : 'solid');
}

/** A tab's shown count, and the hidden description that gives the full count. */
export function TabCount({
  id,
  count,
  countMax,
  countLabel,
  countVariant,
  countTone,
}: TabCountProps) {
  const strings = useText(commonStrings);
  const { locale } = useLocale();
  return (
    <>
      {' '}
      <Badge
        className={hooks.slotClass('count')}
        aria-label={formatCount(count, locale, { max: countMax })}
        count={count}
        max={countMax}
        variant={toCountVariant(countVariant, countTone)}
        tone={countTone}
        size="sm"
      />
      <span id={id} hidden>
        {countLabel ?? strings.itemCount(count)}
      </span>
    </>
  );
}

/** A tab's status dot, and the hidden description the tab reads before its count. */
export function TabStatusDot({ id, status }: { id: string; status: TabStatus }) {
  return (
    <>
      <StatusDot
        className={hooks.slotClass('status')}
        tone={status.tone}
        description={status.description}
        isDescribedElsewhere
      />
      <span id={id} hidden>
        {status.description}
      </span>
    </>
  );
}

const stopPropagation = (event: PointerEvent | MouseEvent) => event.stopPropagation();

/**
 * The close mark of a removable tab. It takes pointer presses only, without selecting the tab;
 * keyboard users press Delete on the focused tab, which the tab announces in `aria-keyshortcuts`.
 */
export function TabRemoveMark({ onRemove }: { onRemove: () => void }) {
  return (
    <span
      {...hooks.slot('remove')}
      aria-hidden="true"
      onPointerDown={stopPropagation}
      onPointerUp={stopPropagation}
      onDoubleClick={stopPropagation}
      onMouseDown={(event) => {
        // Closing a tab neither selects nor focuses it.
        event.preventDefault();
        stopPropagation(event);
      }}
      onClick={(event) => {
        // A linked tab is an anchor, whose click would still navigate after propagation stops.
        event.preventDefault();
        stopPropagation(event);
        onRemove();
      }}
    >
      <Glyph icon={CloseGlyph} />
    </span>
  );
}
