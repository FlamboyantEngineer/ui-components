'use client';

import { createContext } from 'react';

/**
 * The element of a titled container's header where a child may draw its own controls beside the
 * title (a `DockPanelSegment` offers it to the `GitGraph` inside), or `null` where there is none
 * yet. A child that finds none draws them in its own body.
 */
export const HeaderSlotContext = createContext<HTMLElement | null>(null);
