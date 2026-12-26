'use client';

import { type ReactNode, useId } from 'react';
import type { BaseProps, RefProps } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, editingStrings } from '../../core/strings/index.js';
import { usePress } from '../../primitives/index.js';
import { mergeProps } from '../../utils/merge-props.js';
import { useScopedLock } from '../field/field.js';
import { VisuallyHidden } from '../visually-hidden/visually-hidden.js';
import { FormLayoutChildren, FormLayoutDesignerContext } from './form-layout-designer-node.js';
import { formLayoutDesignerHooks as hooks } from './form-layout-hooks.js';
import { findFormLayoutNode, type FormLayoutNode } from './form-layout-tree.js';
import {
  type FormLayoutDesignerModel,
  type FormLayoutDesignerState,
  type FormLayoutNodePatch,
  type FormLayoutPaletteEntry,
  useFormLayoutDesigner,
} from './use-form-layout-designer.js';
import { useFormLayoutEntryDrag } from './use-form-layout-drag.js';

export interface FormLayoutDesignerProps<D = unknown>
  extends FormLayoutDesignerState<D>, RefProps<HTMLDivElement>, BaseProps {
  /**
   * Draws the selected node's properties beside the canvas, such as a `PropertyPanel`; `update`
   * changes the properties a patch names and keeps the node's id. A patch whose type or children
   * the node's place refuses changes nothing.
   */
  renderInspector?:
    | ((node: FormLayoutNode<D>, update: (patch: FormLayoutNodePatch<D>) => void) => ReactNode)
    | undefined;
  /** Names the canvas. Defaults to the provider string `formLayoutCanvas`. */
  'aria-label'?: string | undefined;
}

/**
 * A palette entry: a button that adds its node on press and drags it into the canvas. The entry is
 * itself the draggable element, so its press handling leaves the browser's drag alone.
 */
function PaletteEntry({
  entry,
  model,
}: {
  entry: FormLayoutPaletteEntry;
  model: FormLayoutDesignerModel<unknown>;
}) {
  const { dragProps, isDragging } = useFormLayoutEntryDrag({
    entryKey: entry.id,
    label: entry.label,
    drag: model.drag,
  });
  const { pressProps } = usePress({ onPress: () => model.add(entry.id) });
  return (
    <button
      type="button"
      {...mergeProps(dragProps, pressProps)}
      {...hooks.slot('palette-item', { dragging: isDragging })}
      data-key={entry.id}
    >
      {entry.label}
    </button>
  );
}

/**
 * Designs a nested form layout: a palette of nodes to add, a canvas of sections, rows and grids
 * whose nodes are selected, moved by handle or Alt+Arrow keys and removed, and the host's inspector
 * for the selected node. The layout and selection may be controlled; every edit reaches
 * `onChange` with what it did, and persistence, ids and history stay with the host.
 */
export function FormLayoutDesigner<D = unknown>(given: FormLayoutDesignerProps<D>) {
  const { isDisabled, isReadOnly, data } = useScopedLock(given);
  const props = { ...given, isDisabled, isReadOnly };
  const { ref, className, id, renderInspector, palette = [], 'aria-label': ariaLabel } = props;
  const strings = useText(commonStrings, editingStrings);
  const hintId = useId();
  const { model, canvasRef } = useFormLayoutDesigner(props);
  const { layout, selectedKey } = model;
  const selected = selectedKey === null ? null : findFormLayoutNode(layout, selectedKey)?.node;
  const tabStopId = selected?.id ?? layout[0]?.id ?? null;
  const context = {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the shared context hands the model back only to parts drawn for this designer's own field type
    model: model as FormLayoutDesignerModel<unknown>,
    types: props.types,
    tabStopId,
    hintId,
  };
  return (
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the context holds node data as unknown; the designer's nodes read it back with this designer's data type.
    <FormLayoutDesignerContext value={context as never}>
      <div
        ref={ref}
        id={id}
        {...hooks.root({
          className,
          props,
          data,
        })}
      >
        {palette.length > 0 && model.isEditable ? (
          <div {...hooks.slot('palette')} role="group" aria-label={strings.formLayoutPalette}>
            {palette.map((entry) => (
              <PaletteEntry
                key={entry.id}
                entry={entry as FormLayoutPaletteEntry}
                model={context.model}
              />
            ))}
          </div>
        ) : null}
        <div
          ref={canvasRef}
          {...hooks.slot('canvas', { empty: layout.length === 0 })}
          role="group"
          aria-label={ariaLabel ?? strings.formLayoutCanvas}
          tabIndex={layout.length === 0 ? 0 : -1}
        >
          {layout.length === 0 ? (
            <div {...hooks.slot('empty')}>{strings.formLayoutEmpty}</div>
          ) : null}
          <FormLayoutChildren
            parentId={null}
            nodes={layout}
            arrangement="stack"
            name={strings.formLayoutTopLevel}
          />
        </div>
        {selected && renderInspector ? (
          <div {...hooks.slot('inspector')}>
            {renderInspector(selected, (patch) => model.update(selected.id, patch))}
          </div>
        ) : null}
        <VisuallyHidden id={hintId}>{strings.formLayoutKeys}</VisuallyHidden>
        <VisuallyHidden as="div" className={hooks.slotClass('status')} role="status">
          {model.announcement}
        </VisuallyHidden>
      </div>
    </FormLayoutDesignerContext>
  );
}
