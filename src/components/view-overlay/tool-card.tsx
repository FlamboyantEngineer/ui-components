'use client';

// A card over a view that stays open while a tool is in use (UIC-VIEW-OVERLAY-3).

import { type ReactNode, useId } from 'react';
import { CloseGlyph } from '../../core/glyphs.js';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { Button } from '../button/button.js';
import { InViewOverlayCell } from './view-overlay.js';
import type { ViewOverlayAnchor } from './view-overlay-anchors.js';
import { toolCardHooks as hooks } from './view-overlay-hooks.js';

export interface ToolCardProps extends BaseProps, RefProps<HTMLDivElement> {
  /** Names the card and its tool, on one line at its top. */
  title: string;
  /** Where it stands over the view. Defaults to `top-end`. */
  anchor?: ViewOverlayAnchor | undefined;
  /** A close button after the title, named `Close` and described by the title. Defaults to true. */
  isClosable?: boolean | undefined;
  /** The close button was pressed: the caller stops showing the card. */
  onClose?: (() => void) | undefined;
  children: ReactNode;
}

/**
 * A raised card over a `ViewOverlay` (UIC-VIEW-OVERLAY-3.1): a group named by its title, with a
 * close button, whose content scrolls under the title where the view is short. It takes no focus
 * as it opens and leaves Escape to the tool.
 */
export function ToolCard(props: ToolCardProps) {
  const {
    title,
    anchor = 'top-end',
    isClosable = true,
    onClose,
    children,
    className,
    id,
    ref,
  } = props;
  const strings = useText(commonStrings);
  const titleId = useId();
  return (
    <InViewOverlayCell anchor={anchor}>
      <div
        {...hooks.root({ className, props })}
        ref={ref}
        id={id}
        role="group"
        aria-labelledby={titleId}
      >
        <div {...hooks.slot('header')}>
          <span {...hooks.slot('title')} id={titleId} title={title}>
            {title}
          </span>
          {isClosable ? (
            <Button
              {...hooks.slot('close')}
              variant="ghost"
              size="sm"
              icon={CloseGlyph}
              label={strings.close}
              aria-describedby={titleId}
              onPress={onClose}
            />
          ) : null}
        </div>
        <div {...hooks.slot('body')}>{children}</div>
      </div>
    </InViewOverlayCell>
  );
}
