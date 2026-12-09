// The menu entry a row's collapsed item becomes in its "more" menu, shared by the rows that collapse
// items described as data (ToolbarRow, ActionRow), so a collapsed item keeps its state.

/** What a collapsed item brings to its menu entry. */
interface OverflowItem<K, I, P> {
  id: K;
  label: string;
  icon?: I | undefined;
  isDisabled?: boolean | undefined;
  /** The item's action is running: the entry shows it as pending. */
  isPending?: boolean | undefined;
  /** A toggle item: the entry is a check item, checked while it is on. */
  isSelected?: boolean | undefined;
  /** Runs when the entry is chosen. */
  onPress?: P | undefined;
}

/**
 * An overflow menu entry for a collapsed item: its label, icon, disabled and pending state, and a
 * check item for a toggle, so the menu shows the item as the row did.
 */
export function toOverflowMenuEntry<K, I, P>(item: OverflowItem<K, I, P>) {
  const { id, label, icon, isDisabled, isPending, isSelected, onPress } = item;
  const entry = { id, label, icon, isDisabled, isPending, onPress };
  return isSelected === undefined ? entry : { ...entry, isSelected };
}
