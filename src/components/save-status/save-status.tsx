'use client';

import { useRef, useState } from 'react';
import { CheckGlyph, ErrorGlyph, type GlyphComponent, OfflineGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { useDelayedFlag } from '../../utils/use-delayed-flag.js';
import { useEnterExit } from '../../utils/use-enter-exit.js';
import { toFocusHolder, useFocusHandover } from '../../utils/use-focus-handover.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Button } from '../button/button.js';
import { Icon } from '../icon/icon.js';
import { TruncationTooltip } from '../tooltip/tooltip.js';

/**
 * Where an editor's changes stand: `idle` shows nothing, `dirty` has unsaved changes, `saving` is
 * writing them, `saved` has written them, `error` failed and `offline` cannot reach the store.
 */
export type SaveStatusPhase = 'idle' | 'dirty' | 'saving' | 'saved' | 'error' | 'offline';

/** The phases that show a label. */
export type SaveStatusLabelPhase = Exclude<SaveStatusPhase, 'idle'>;

export interface SaveStatusProps extends RefProps<HTMLSpanElement>, BaseProps {
  /** Where the changes stand. */
  phase: SaveStatusPhase;
  /** Replaces the provider's label of any phase, such as the reason a save failed. */
  labels?: Partial<Record<SaveStatusLabelPhase, string>> | undefined;
  /** Draws a Retry button in the `error` phase that calls this. */
  onRetry?: (() => void) | undefined;
  /** Milliseconds after which the `saved` label fades out. Without it the label stays. */
  hideSavedAfter?: number | undefined;
}

const hooks = createHooks('save-status', ['message', 'icon', 'label', 'retry']);

const phaseGlyphs: Partial<Record<SaveStatusPhase, GlyphComponent>> = {
  saved: CheckGlyph,
  error: ErrorGlyph,
  offline: OfflineGlyph,
};

/**
 * An editor's save status: a label and glyph for the phase in a polite live region, so each change
 * is announced without moving focus, and a Retry button after a failed save.
 */
export function SaveStatus({
  ref,
  phase,
  labels,
  onRetry,
  hideSavedAfter,
  className,
  ...rest
}: SaveStatusProps) {
  const strings = useText(commonStrings, contentStrings);
  const rootRef = useRef<HTMLSpanElement>(null);
  const rootRefs = useMergedRefs(rootRef, ref);
  // Retry leaves as the next save starts; focus waits on the message.
  const messageRef = useRef<HTMLSpanElement>(null);
  const retryRef = useFocusHandover<HTMLButtonElement>(() => toFocusHolder(messageRef.current));
  const isHidden = useDelayedFlag(phase === 'saved', hideSavedAfter);
  // The fade in needs no measuring before paint: its animations are read a frame later.
  const { isMounted, isEntering, isExiting } = useEnterExit(
    rootRef,
    phase !== 'idle' && !isHidden,
    {
      readsEnterLater: true,
    },
  );
  // Going to `idle` draws the phase being left while its exit runs, as a hidden `saved` does.
  const [leftPhase, setLeftPhase] = useState(phase);
  if (phase !== 'idle' && phase !== leftPhase) setLeftPhase(phase);
  const drawn = phase === 'idle' ? leftPhase : phase;
  const glyph = phaseGlyphs[drawn];
  const showLabel = isMounted && drawn !== 'idle';
  return (
    <span
      {...rest}
      {...hooks.root({
        className,
        data: { phase, entering: isEntering, exiting: isExiting },
      })}
      ref={rootRefs}
    >
      <span {...hooks.slot('message')} ref={messageRef} role="status">
        {showLabel ? (
          <>
            {glyph ? <Icon icon={glyph} className={hooks.slotClass('icon')} /> : null}
            <TruncationTooltip className={hooks.slotClass('label')}>
              {labels?.[drawn] ?? strings.saveStatus(drawn)}
            </TruncationTooltip>
          </>
        ) : null}
      </span>
      {phase === 'error' && onRetry ? (
        <Button
          ref={retryRef}
          size="xs"
          variant="link"
          className={hooks.slotClass('retry')}
          onPress={onRetry}
        >
          {strings.retry}
        </Button>
      ) : null}
    </span>
  );
}
