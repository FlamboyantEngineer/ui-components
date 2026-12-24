'use client';

import { Fragment, type ReactNode } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Avatar, type AvatarIdentity, getDisplayName } from '../avatar/avatar.js';
import { PreviewTrigger, type PreviewTriggerType } from '../hover-card/hover-card.js';
import { RelativeTime, type RelativeTimeProps } from '../relative-time/relative-time.js';
import { findOpeningTime, parseAttributionTemplate } from './attribution-template.js';

export interface AttributionProps
  extends
    BaseProps,
    RefProps<HTMLSpanElement>,
    Pick<RelativeTimeProps, 'fallbackAfterDays' | 'getNow' | 'timeZone' | 'showTooltip'> {
  /** When it happened: an ISO 8601 date or date and time. */
  time: string | null | undefined;
  /** Who did it. */
  person?: AvatarIdentity | undefined;
  /**
   * The sentence, with `{time}` and `{person}` tokens (`Edited {time} by {person}`). Defaults to the
   * provider's `attribution` string with a person and to `{time}` alone without one.
   */
  template?: string | undefined;
  /** Draws the person's avatar before their name. */
  showAvatar?: boolean | undefined;
  /** A card about the person, such as their details, that their name opens. */
  card?: ReactNode;
  /** How `card` opens: on press (the default), or on hover and keyboard focus after a delay. */
  cardTrigger?: PreviewTriggerType | undefined;
}

const hooks = createHooks('attribution', ['time', 'person', 'avatar', 'name']);

/** The person's avatar and name, as a card trigger when there is a card. */
function AttributionPerson({
  person,
  showAvatar,
  card,
  cardTrigger,
}: Pick<AttributionProps, 'person' | 'showAvatar' | 'card' | 'cardTrigger'>) {
  const strings = useText(commonStrings, contentStrings);
  const content = (
    <>
      {person && showAvatar ? (
        <Avatar {...person} size="xs" decorative className={hooks.slotClass('avatar')} />
      ) : null}
      <span {...hooks.slot('name')}>{getDisplayName(person?.name ?? '', strings.unnamed)}</span>
    </>
  );
  if (!card) return <span {...hooks.slot('person')}>{content}</span>;
  return (
    <PreviewTrigger preview={card} trigger={cardTrigger} className={hooks.slotClass('person')}>
      {content}
    </PreviewTrigger>
  );
}

/**
 * Who did something and when, as one sentence (`Edited 5 minutes ago by Maria Santos`): literal text
 * from a template, a live `RelativeTime` and the person's name, which can open their card.
 */
export function Attribution({
  time,
  person,
  template,
  showAvatar = false,
  card,
  cardTrigger,
  fallbackAfterDays,
  getNow,
  timeZone,
  showTooltip,
  className,
  ...rest
}: AttributionProps) {
  const strings = useText(commonStrings, contentStrings);
  const segments = parseAttributionTemplate(template ?? (person ? strings.attribution : '{time}'));
  const openingTime = findOpeningTime(segments);
  return (
    <span {...rest} {...hooks.root({ className })}>
      {segments.map((segment) => {
        if (segment.kind === 'text')
          return <Fragment key={segment.offset}>{segment.text}</Fragment>;
        if (segment.kind === 'person') {
          return (
            <AttributionPerson
              key={segment.offset}
              person={person}
              showAvatar={showAvatar}
              card={card}
              cardTrigger={cardTrigger}
            />
          );
        }
        return (
          <RelativeTime
            key={segment.offset}
            value={time}
            fallbackAfterDays={fallbackAfterDays}
            getNow={getNow}
            timeZone={timeZone}
            showTooltip={showTooltip}
            capitalize={segment.offset === openingTime}
            placeholder={strings.unknownTime}
            className={hooks.slotClass('time')}
          />
        );
      })}
    </span>
  );
}
