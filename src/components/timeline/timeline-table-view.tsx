'use client';

import type { ComponentType } from 'react';
import { useText } from '../../core/provider.js';
import { commonStrings } from '../../core/strings/index.js';
import { listTabbables } from '../../utils/tabbable.js';
import { useFocusHandover } from '../../utils/use-focus-handover.js';
import {
  createModuleLoader,
  type LoadedModule,
  useLoadedModule,
} from '../../utils/use-loaded-module.js';
import { InlineError } from '../inline-error/inline-error.js';
import { timelineHooks as hooks } from './timeline-hooks.js';
import type { TimelineTableProps } from './timeline-table.js';

/** Downloaded when a timeline first shows its table view, so a chart does not carry the table. */
const tableLoader = createModuleLoader<ComponentType<TimelineTableProps>>(
  async () => (await import('./timeline-table.js')).TimelineTable,
);

/** The table, downloaded once a timeline shows it. */
export function useTimelineTable(isShown: boolean) {
  return useLoadedModule(tableLoader, isShown);
}

/** The table view: empty until the table is downloaded, or why it is not there, with Retry. */
export function TimelineTableView({
  table,
  selection,
  ...props
}: Omit<TimelineTableProps, 'selectionMode' | 'selectedKeys' | 'onSelectionChange'> & {
  table: LoadedModule<ComponentType<TimelineTableProps>>;
  selection: Pick<TimelineTableProps, 'selectionMode'> & {
    selected: TimelineTableProps['selectedKeys'];
    replace: TimelineTableProps['onSelectionChange'];
  };
}) {
  const strings = useText(commonStrings);
  const { module: Table, hasFailed, load } = table;
  // Retry leaves with its focus, which the table then takes.
  const retryRef = useFocusHandover<HTMLDivElement>((root) =>
    root ? listTabbables(root)[0] : null,
  );
  if (Table) {
    return (
      <Table
        {...props}
        selectionMode={selection.selectionMode}
        selectedKeys={selection.selected}
        onSelectionChange={selection.replace}
      />
    );
  }
  if (!hasFailed) return null;
  return (
    <InlineError ref={retryRef} className={hooks.slotClass('table')} onRetry={load}>
      {strings.actionFailed}
    </InlineError>
  );
}
