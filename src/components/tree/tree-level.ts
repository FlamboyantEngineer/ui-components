import { measuredProperty } from '../../core/hooks.js';

/** The level a row publishes for its indent, from React Aria's render props of a row. */
export const getLevelStyle = ({ level }: { level: number }) =>
  measuredProperty('tree-level', String(level));

/** The collection key of a new item's row (UIC-TREE-10.1): an encoded item key never holds a colon. */
export const treeDraftKey = 'draft:new';
