'use client';

import { type RefObject, useRef, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import { useText } from '../../core/provider.js';
import {
  commonStrings,
  contentStrings,
  editingStrings,
  fieldStrings,
  richTextStrings,
} from '../../core/strings/index.js';
import { REANNOUNCE_MARK } from '../../utils/reannounce.js';
import { useFocusRequest } from '../../utils/use-focus-request.js';
import {
  canPlaceFormLayoutNode,
  findFormLayoutNode,
  flattenFormLayout,
  type FormLayoutNode,
  type FormLayoutPlace,
  type FormLayoutRules,
  type FormLayoutValue,
  insertFormLayoutNode,
  moveFormLayoutNode,
  nextFormLayoutPlace,
  removeFormLayoutNode,
  updateFormLayoutNode,
  validateFormLayout,
} from './form-layout-tree.js';
import { formLayoutNodeLabel, type FormLayoutTypes } from './form-layout-types.js';
import { useFormLayoutDrag } from './use-form-layout-drag.js';

/** A palette entry: a kind of node the reader can add, made fresh by the host on each add. */
export interface FormLayoutPaletteEntry<D = unknown> {
  id: string;
  label: string;
  /** The type of the nodes it adds, which decides where they may go. */
  type: string;
  /** Makes the node to add, with an id the host chose and no other node holds. */
  create: () => FormLayoutNode<D>;
}

/** What an edit did, passed with the new layout. */
export type FormLayoutChange =
  | { kind: 'move' | 'insert'; id: string; place: FormLayoutPlace }
  | { kind: 'remove' | 'update'; id: string };

export interface FormLayoutDesignerState<D> {
  value?: FormLayoutValue<D> | undefined;
  defaultValue?: FormLayoutValue<D> | undefined;
  onChange?: ((layout: FormLayoutValue<D>, change: FormLayoutChange) => void) | undefined;
  /** The id of the selected node, or null for none (controlled). */
  selectedKey?: string | null | undefined;
  /** The node selected at first while `selectedKey` is not given. */
  defaultSelectedKey?: string | null | undefined;
  onSelectionChange?: ((key: string | null) => void) | undefined;
  types: FormLayoutTypes<D>;
  rootAccepts?: ((type: string) => boolean) | undefined;
  palette?: readonly FormLayoutPaletteEntry<D>[] | undefined;
  isReadOnly?: boolean | undefined;
  isDisabled?: boolean | undefined;
}

/** What an inspector may change on a node: anything but its id, which the layout keeps. */
export type FormLayoutNodePatch<D = unknown> = Partial<Omit<FormLayoutNode<D>, 'id'>>;

const noNodes: FormLayoutValue<never> = [];

/** The issues of `next` that `layout` did not have, as `id` and reason. */
function addsIssues<D>(
  layout: FormLayoutValue<D>,
  next: FormLayoutValue<D>,
  rules: FormLayoutRules,
): boolean {
  const known = new Set(
    validateFormLayout(layout, rules).map(({ id, reason }) => `${reason}:${id}`),
  );
  return validateFormLayout(next, rules).some(({ id, reason }) => !known.has(`${reason}:${id}`));
}
const nodeSelector = '.ui-form-layout-designer__node';

/** Where a removed node's focus goes: its next sibling, else the one before, else its container. */
function neighbourOf<D>(layout: FormLayoutValue<D>, id: string): string | null {
  const found = findFormLayoutNode(layout, id);
  if (!found) return null;
  const siblings =
    found.parentId === null
      ? layout
      : (findFormLayoutNode(layout, found.parentId)?.node.children ?? []);
  return siblings[found.index + 1]?.id ?? siblings[found.index - 1]?.id ?? found.parentId ?? null;
}

/** Whether a palette subtree would repeat an id within itself or in the host's current layout. */
function repeatsNodeId<D>(layout: FormLayoutValue<D>, node: FormLayoutNode<D>): boolean {
  if (!node.children?.length) return findFormLayoutNode(layout, node.id) !== null;
  const ids = new Set(flattenFormLayout(layout).map((item) => item.id));
  for (const item of flattenFormLayout([node])) {
    if (ids.has(item.id)) return true;
    ids.add(item.id);
  }
  return false;
}

/** Moves focus to the node `id` names, or the canvas for null, once the edit has rendered. */
function useNodeFocus(canvasRef: RefObject<HTMLDivElement | null>) {
  const requestFocus = useFocusRequest();
  return (id: string | null) =>
    requestFocus(() =>
      id === null
        ? canvasRef.current
        : [...(canvasRef.current?.querySelectorAll<HTMLElement>(nodeSelector) ?? [])].find(
            (element) => element.dataset.key === id,
          ),
    );
}

interface EditContext<D> {
  props: FormLayoutDesignerState<D>;
  layout: FormLayoutValue<D>;
  setLayout: (layout: FormLayoutValue<D>) => void;
  rules: FormLayoutRules;
  select: (id: string | null) => void;
  focusNode: (id: string | null) => void;
}

/** The edits: each checks the rules, reports the change, announces it and moves focus after it. */
function useFormLayoutEdits<D>({
  props,
  layout,
  setLayout,
  rules,
  select,
  focusNode,
}: EditContext<D>) {
  const { types, palette = [], onChange } = props;
  const strings = useText(
    commonStrings,
    contentStrings,
    editingStrings,
    fieldStrings,
    richTextStrings,
  );
  // Every other announcement carries the mark, so the same words in a row are read again.
  const [announced, setAnnounced] = useState({ text: '', count: 0 });
  const setAnnouncement = (text: string) =>
    setAnnounced((previous) => ({ text, count: previous.count + 1 }));
  const isMarked = announced.count > 0 && announced.count % 2 === 0;
  const announcement = isMarked ? announced.text + REANNOUNCE_MARK : announced.text;
  const isEditable = !props.isReadOnly && !props.isDisabled;
  const labelOf = (node: FormLayoutNode<D>) => formLayoutNodeLabel(node, types);
  const containerName = (next: FormLayoutValue<D>, parentId: string | null) => {
    const parent = parentId === null ? null : findFormLayoutNode(next, parentId)?.node;
    return parent ? labelOf(parent) : strings.formLayoutTopLevel;
  };
  const commit = (next: FormLayoutValue<D>, change: FormLayoutChange) => {
    setLayout(next);
    onChange?.(next, change);
  };
  const place = (
    node: FormLayoutNode<D>,
    next: FormLayoutValue<D>,
    { to, kind }: { to: FormLayoutPlace; kind: 'move' | 'insert' },
  ) => {
    commit(next, { kind, id: node.id, place: to });
    const announce = kind === 'move' ? strings.formLayoutMoved : strings.formLayoutAdded;
    setAnnouncement(announce(labelOf(node), containerName(next, to.parentId), to.index + 1));
    select(node.id);
    focusNode(node.id);
  };
  const move = (id: string, to: FormLayoutPlace) => {
    const found = findFormLayoutNode(layout, id);
    if (!isEditable || !found) return;
    if (!canPlaceFormLayoutNode(layout, rules, { type: found.node.type, id, place: to })) return;
    place(found.node, moveFormLayoutNode(layout, id, to), { to, kind: 'move' });
  };
  const insert = (entryId: string, to: FormLayoutPlace) => {
    const entry = palette.find((candidate) => candidate.id === entryId);
    if (
      !isEditable ||
      !entry ||
      !canPlaceFormLayoutNode(layout, rules, { type: entry.type, place: to })
    )
      return;
    const node = entry.create();
    if (repeatsNodeId(layout, node)) return;
    place(node, insertFormLayoutNode(layout, node, to), { to, kind: 'insert' });
  };
  const remove = (id: string) => {
    const found = findFormLayoutNode(layout, id);
    if (!isEditable || !found || found.node.isLocked) return;
    const neighbour = neighbourOf(layout, id);
    commit(removeFormLayoutNode(layout, id), { kind: 'remove', id });
    setAnnouncement(strings.formLayoutRemoved(labelOf(found.node)));
    select(neighbour);
    focusNode(neighbour);
  };
  /** Changes a node's properties, never its id; a type or children its place refuses change nothing. */
  const update = (id: string, patch: FormLayoutNodePatch<D>) => {
    if (!isEditable || !findFormLayoutNode(layout, id)) return;
    const next = updateFormLayoutNode(layout, id, (node) => ({ ...node, ...patch, id }));
    if (addsIssues(layout, next, rules)) return;
    commit(next, { kind: 'update', id });
  };
  return { announcement, isEditable, move, insert, remove, update };
}

/** The places a palette entry's node may go, best first: into the selection, after it, at the end. */
function addPlaces<D>(
  layout: FormLayoutValue<D>,
  types: FormLayoutTypes<D>,
  selectedKey: string | null,
) {
  const found = selectedKey === null ? null : findFormLayoutNode(layout, selectedKey);
  const places: FormLayoutPlace[] = [];
  if (found && types[found.node.type]?.arrangement) {
    places.push({ parentId: found.node.id, index: found.node.children?.length ?? 0 });
  }
  if (found) places.push({ parentId: found.parentId, index: found.index + 1 });
  places.push({ parentId: null, index: layout.length });
  return places;
}

/** The designer's layout, selection, edits, announcements and focus, and its canvas's ref. */
export function useFormLayoutDesigner<D>(props: FormLayoutDesignerState<D>) {
  const { types, palette = [] } = props;
  const rules: FormLayoutRules = { types, rootAccepts: props.rootAccepts };
  const [layout, setLayout] = useControllableState(props.value, props.defaultValue ?? noNodes);
  const [selectedKey, select] = useControllableState(
    props.selectedKey,
    props.defaultSelectedKey ?? null,
    props.onSelectionChange,
  );
  const canvasRef = useRef<HTMLDivElement>(null);
  const focusNode = useNodeFocus(canvasRef);
  const edits = useFormLayoutEdits({ props, layout, setLayout, rules, select, focusNode });
  const entryOf = (entryId: string) => palette.find((entry) => entry.id === entryId);
  const drag = useFormLayoutDrag({
    layout,
    rules,
    entryType: (entryId) => entryOf(entryId)?.type,
    onMove: edits.move,
    onInsert: edits.insert,
  });
  const model = {
    layout,
    selectedKey,
    select,
    announcement: edits.announcement,
    isEditable: edits.isEditable,
    drag: edits.isEditable ? drag : null,
    remove: edits.remove,
    update: edits.update,
    /** Moves a node to the next place in document order its type may go to. */
    step: (id: string, direction: 'previous' | 'next') => {
      const to = nextFormLayoutPlace(layout, rules, { id, direction });
      if (to) edits.move(id, to);
    },
    /** Adds an entry's node into the selected container, after the selected node, or at the end. */
    add: (entryId: string) => {
      const entry = entryOf(entryId);
      const to = addPlaces(layout, types, selectedKey).find(
        (candidate) =>
          entry && canPlaceFormLayoutNode(layout, rules, { type: entry.type, place: candidate }),
      );
      if (to) edits.insert(entryId, to);
    },
    /** Focuses and selects the node before or after `id` in document order, or the first or last. */
    focusAlong: (id: string, to: 'previous' | 'next' | 'first' | 'last') => {
      const ids = flattenFormLayout(layout).map((node) => node.id);
      const at = ids.indexOf(id);
      const target =
        to === 'first' ? ids[0] : to === 'last' ? ids.at(-1) : ids[at + (to === 'next' ? 1 : -1)];
      if (target === undefined) return;
      select(target);
      focusNode(target);
    },
  };
  return { model, canvasRef };
}

export type FormLayoutDesignerModel<D> = ReturnType<typeof useFormLayoutDesigner<D>>['model'];
