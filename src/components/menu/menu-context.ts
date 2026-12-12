'use client';

import { createContext } from 'react';
import type { Size } from '../../core/props.js';

export type MenuSize = Extract<Size, 'sm' | 'md' | 'lg'>;

/** The row density of the enclosing menu, which submenus and item icons take. */
export const MenuSizeContext = createContext<MenuSize>('md');

/**
 * The side, in reading terms, on which the enclosing menu's submenus open: `end` unless the room
 * there is too narrow for a menu as wide as this one, or this menu itself opened toward the start.
 */
export type MenuFlow = 'start' | 'end';

export const MenuFlowContext = createContext<MenuFlow>('end');
