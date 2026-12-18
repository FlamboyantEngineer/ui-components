// Neutral models and reasoning efforts for the Chat Model Picker and Chat labs.

import type { ChatEffortOption, ChatModelOption } from '../../src/components/chat/index.js';
import { WarningGlyph } from '../../src/core/glyphs.js';

export const labEfforts: ChatEffortOption[] = [
  { id: 'low', label: 'Low', description: 'Fastest replies' },
  {
    id: 'medium',
    label: 'Medium',
    description: 'A balance of speed and depth',
    chips: [{ label: 'Recommended' }],
  },
  {
    id: 'high',
    label: 'High',
    description: 'Takes longer, thinks harder',
    chips: [{ label: '2× usage', tone: 'warning', icon: WarningGlyph }],
  },
];

/** Six effort steps for the slider, the top two with their own fills. */
export const labSteppedEfforts: ChatEffortOption[] = [
  { id: 'light', label: 'Light' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'extra-high', label: 'Extra High' },
  { id: 'max', label: 'Max', sliderFill: 'gradient' },
  { id: 'ultra', label: 'Ultra', sliderFill: 'sparkles' },
];

/** Host-named steps in the host's order, with fills on steps other than the last. */
export const labCustomEfforts: ChatEffortOption[] = [
  { id: 'glance', label: 'Glance' },
  { id: 'read', label: 'Read', sliderFill: 'gradient' },
  { id: 'study', label: 'Study', sliderFill: 'sparkles' },
  { id: 'review', label: 'Review' },
];

/** One model taking every custom step, starting on the sparkles step. */
export const labCustomModels: ChatModelOption[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Thoughtful answers for most work',
    defaultEffort: 'study',
  },
];

/** One model taking every stepped effort. */
export const labSteppedModels: ChatModelOption[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Thoughtful answers for most work',
    defaultEffort: 'ultra',
  },
];

/** Info text the labs show at the head of the efforts and of the More models. */
export const labEffortInfo = 'More effort gives more thorough replies, but takes longer.';
export const labMoreModelsInfo = 'Older and preview models.';

export const labModels: ChatModelOption[] = [
  {
    id: 'swift',
    label: 'Swift',
    description: 'Quick answers to everyday questions',
    efforts: ['low', 'medium'],
    defaultEffort: 'low',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Thoughtful answers for most work',
    defaultEffort: 'medium',
  },
  {
    id: 'deep',
    label: 'Deep',
    description: 'Careful reasoning for hard problems',
    chips: [{ label: 'New', tone: 'info' }],
    efforts: ['medium', 'high'],
    defaultEffort: 'high',
  },
  {
    id: 'classic',
    label: 'Classic',
    description: 'Answers straight away, without reasoning',
    group: 'more',
    efforts: [],
  },
  {
    id: 'max',
    label: 'Max',
    chips: [{ label: 'Preview', tone: 'info' }],
    group: 'more',
    isDisabled: true,
    disabledReason: 'Not available in this workspace',
  },
];

/** Names a model and, when the model takes it, an effort, as in "Deep, high effort". */
export function describeModelChoice(modelId: string, effortId: string): string {
  const model = labModels.find((entry) => entry.id === modelId);
  const effort = labEfforts.find((entry) => entry.id === effortId);
  if (!model) return modelId;
  const takesEffort = model.efforts?.includes(effortId) ?? true;
  return takesEffort && effort
    ? `${model.label}, ${effort.label.toLowerCase()} effort`
    : model.label;
}
