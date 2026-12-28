'use client';

import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import {
  ChevronDownGlyph,
  ChevronUpGlyph,
  FitPageGlyph,
  FitWidthGlyph,
  type GlyphComponent,
  MoreVerticalGlyph,
  SidebarGlyph,
} from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { commonStrings, contentStrings } from '../../core/strings/index.js';
import { Input, Label, NumberField, useLocale } from '../../primitives/index.js';
import { getNumberFormat } from '../../utils/intl-format.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { Button } from '../button/button.js';
import { DropdownMenu } from '../dropdown-menu/dropdown-menu.js';
import { ToolbarRow } from '../toolbar-row/toolbar-row.js';
import { ZoomControlBase } from '../zoom-control/zoom-control.js';
import { PdfViewerSearch } from './pdf-viewer-search.js';
import { pdfViewerHooks as hooks } from './styling-hooks.js';
import type { PdfSearchControls } from './use-pdf-search.js';
import type { PdfZoomState } from './use-pdf-zoom.js';

/** The document commands of the toolbar's menu. */
export interface PdfCommands {
  rotate(degrees: 90 | -90): void;
  print: () => void;
  download: () => void;
}

interface PdfViewerToolbarProps {
  label: string;
  /** A nested file shows in place of the document: the toolbar stays mounted, hidden. */
  isHidden: boolean;
  isReady: boolean;
  zoom: PdfZoomState;
  pageCount: number;
  currentPage: number;
  onPageChange(pageIndex: number): void;
  search: PdfSearchControls;
  /** The viewer's own find field. */
  findFieldRef: RefObject<HTMLInputElement | null>;
  sidebar: { isOpen: boolean; setOpen(isOpen: boolean): void };
  commands: PdfCommands;
  /** The viewer's keyboard shortcuts. */
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  actions?: ReactNode;
  leadingActions?: ReactNode;
  /** Draws the find controls in place of the viewer's own. */
  renderSearch?: ((search: PdfSearchControls) => ReactNode) | undefined;
}

type PdfViewerPageNavProps = Pick<
  PdfViewerToolbarProps,
  'isReady' | 'pageCount' | 'currentPage' | 'onPageChange'
>;

interface PdfFitMode {
  zoom: 'page-width' | 'page-fit';
  glyph: GlyphComponent;
  /** The provider string that names the button. */
  stringKey: 'fitWidth' | 'fitPage';
}

const wholePercent: Intl.NumberFormatOptions = { maximumFractionDigits: 0 };
const fitModes: readonly PdfFitMode[] = [
  { zoom: 'page-width', glyph: FitWidthGlyph, stringKey: 'fitWidth' },
  { zoom: 'page-fit', glyph: FitPageGlyph, stringKey: 'fitPage' },
];

/** The menu of document commands: rotating the pages, printing them and saving the file. */
function PdfViewerCommands({ isReady, commands }: { isReady: boolean; commands: PdfCommands }) {
  const strings = useText(commonStrings, contentStrings);
  return (
    <DropdownMenu
      iconOnly
      icon={MoreVerticalGlyph}
      label={strings.moreOptions}
      size="sm"
      isDisabled={!isReady}
      items={[
        {
          id: 'rotate-clockwise',
          label: strings.rotateClockwise,
          onPress: () => commands.rotate(90),
        },
        {
          id: 'rotate-counterclockwise',
          label: strings.rotateCounterclockwise,
          onPress: () => commands.rotate(-90),
        },
        { type: 'separator', id: 'output' },
        { id: 'print', label: strings.print, onPress: commands.print },
        { id: 'download', label: strings.download, onPress: commands.download },
      ]}
    />
  );
}

function PdfViewerPageNav({
  isReady,
  pageCount,
  currentPage,
  onPageChange,
}: PdfViewerPageNavProps) {
  const strings = useText(commonStrings, contentStrings);
  const { locale } = useLocale();
  return (
    <div {...hooks.slot('group')}>
      <Button
        icon={ChevronUpGlyph}
        label={strings.previousPage}
        size="sm"
        isDisabled={!isReady || currentPage <= 0}
        focusableWhenDisabled={isReady}
        onPress={() => onPageChange(currentPage - 1)}
      />
      <NumberField
        // React Aria keeps the digits of the text it holds: a new locale starts a new field.
        key={locale}
        className={hooks.slotClass('page-field')}
        value={currentPage + 1}
        minValue={1}
        maxValue={Math.max(pageCount, 1)}
        formatOptions={{ useGrouping: false }}
        isDisabled={!isReady}
        isWheelDisabled
        onChange={(pageNumber) => {
          if (Number.isFinite(pageNumber)) onPageChange(pageNumber - 1);
        }}
      >
        {({ state }) => (
          <>
            <Label className={hooks.slotClass('page-label')}>{strings.page}</Label>
            <Input
              className={hooks.slotClass('page-input')}
              onKeyDownCapture={(event) => {
                if (isComposingKey(event.nativeEvent)) event.stopPropagation();
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || isComposingKey(event.nativeEvent)) return;
                event.preventDefault();
                event.stopPropagation();
                state.setInputValue(
                  getNumberFormat(locale, { useGrouping: false }).format(currentPage + 1),
                );
              }}
            />
          </>
        )}
      </NumberField>
      <span {...hooks.slot('page-total')}>{strings.ofTotal(pageCount)}</span>
      <Button
        icon={ChevronDownGlyph}
        label={strings.nextPage}
        size="sm"
        isDisabled={!isReady || currentPage >= pageCount - 1}
        focusableWhenDisabled={isReady}
        onPress={() => onPageChange(currentPage + 1)}
      />
    </div>
  );
}

/**
 * The caller's leading actions, the sidebar toggle, zoom with its fit modes, page navigation, find,
 * the document commands and the caller's actions, in one toolbar.
 */
export function PdfViewerToolbar({
  label,
  isHidden,
  isReady,
  zoom,
  search,
  findFieldRef,
  sidebar,
  commands,
  onKeyDown,
  actions,
  leadingActions,
  renderSearch,
  ...page
}: PdfViewerToolbarProps) {
  const strings = useText(commonStrings, contentStrings);
  return (
    <div {...hooks.slot('toolbar')} hidden={isHidden} onKeyDown={onKeyDown}>
      <ToolbarRow overflow="scroll" justify="start" aria-label={strings.controlsFor(label)}>
        {isEmptyNode(leadingActions) ? null : (
          <div {...hooks.slot('leading-actions')}>{leadingActions}</div>
        )}
        <Button
          icon={SidebarGlyph}
          label={strings.sidebar}
          size="sm"
          isSelected={sidebar.isOpen}
          aria-pressed={sidebar.isOpen}
          isDisabled={!isReady}
          onPress={() => sidebar.setOpen(!sidebar.isOpen)}
        />
        <ZoomControlBase
          levels={zoom.levels}
          value={zoom.percent}
          onChange={zoom.setZoom}
          formatOptions={wholePercent}
          isDisabled={!isReady}
        />
        {fitModes.map(({ zoom: fit, glyph, stringKey }) => (
          <Button
            key={fit}
            icon={glyph}
            label={strings[stringKey]}
            size="sm"
            isSelected={zoom.zoom === fit}
            aria-pressed={zoom.zoom === fit}
            isDisabled={!isReady}
            onPress={() => zoom.setZoom(fit)}
          />
        ))}
        <PdfViewerPageNav isReady={isReady} {...page} />
        {renderSearch ? (
          renderSearch(search)
        ) : (
          <PdfViewerSearch search={search} fieldRef={findFieldRef} />
        )}
        <PdfViewerCommands isReady={isReady} commands={commands} />
        {isEmptyNode(actions) ? null : <div {...hooks.slot('actions')}>{actions}</div>}
      </ToolbarRow>
    </div>
  );
}
