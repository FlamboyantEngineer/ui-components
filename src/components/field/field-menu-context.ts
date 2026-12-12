'use client';

import { createContext, type HTMLAttributes, type ReactElement, type RefAttributes } from 'react';
import type { IconSource } from '../icon/icon.js';
import type { SignaturePadAction } from '../signature-pad/signature-pad.js';
import type { FieldState } from './field-state.js';

/** The menu layer attaches to the field's existing root, preserving its DOM and focus boundary. */
export interface FieldMenuTargetProps {
  state: FieldState<unknown>;
  label: string;
  onHelp: (() => void) | undefined;
  focusControl: () => void;
  children: ReactElement<HTMLAttributes<HTMLElement> & RefAttributes<HTMLElement>>;
}

export const FieldMenuTargetContext = createContext<
  ((props: FieldMenuTargetProps) => ReactElement) | null
>(null);

/** Control-specific commands run locally, apart from the caller's menu actions. */
export interface FieldMenuCommand {
  id: SignaturePadAction;
  label: string;
  icon: IconSource;
  replacesClear?: boolean;
  run: () => void;
}

export const FieldMenuCommandsContext = createContext<readonly FieldMenuCommand[]>([]);
