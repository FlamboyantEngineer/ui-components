// Sample options for pickers.

import type { ComboboxItem } from '../src/components/combobox/combobox.js';
import { PlusGlyph } from '../src/core/glyphs.js';

export const appleAndPear = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
];

/** Options with a description, an icon, a group and a disabled one. */
export const groupedFruit: ComboboxItem[] = [
  { id: 'apple', label: 'Apple', description: 'Crisp', icon: PlusGlyph },
  { id: 'banana', label: 'Banana' },
  {
    id: 'citrus',
    label: 'Citrus',
    options: [
      { id: 'lemon', label: 'Lemon' },
      { id: 'lime', label: 'Lime', isDisabled: true },
      { id: 'orange', label: 'Orange' },
    ],
  },
];
