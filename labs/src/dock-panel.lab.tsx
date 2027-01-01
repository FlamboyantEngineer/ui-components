import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { Checkbox } from '../../src/components/checkbox/checkbox.js';
import {
  DockPanel,
  type DockPanelHandle,
  DockPanelPane,
} from '../../src/components/dock-panel/dock-panel.js';
import {
  CalendarGlyph,
  EditGlyph as ActionEditGlyph,
  FolderGlyph,
  HelpGlyph,
  InfoGlyph,
  LinkGlyph,
  LockGlyph,
  MoreGlyph as ActionMoreGlyph,
  RefreshGlyph as ActionRefreshGlyph,
  RefreshGlyph,
  SearchGlyph,
  UsersGlyph,
  WarningGlyph,
} from '../../src/core/glyphs.js';
import type { Key } from '../../src/core/props.js';
import { UiProvider } from '../../src/core/provider.js';
import { createMemoryStorage } from '../../src/core/storage.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { FilterComposition } from './composition-workflows-filters.js';
import { UserMenuDemo } from './dock-panel-user-menu-cases.js';
import { LabReadout } from './lab-output.js';
import { requireDefined } from './require-defined.js';

type Position = 'start' | 'end' | 'bottom';

// Lab-only frames so the panel and the main content are visible with or without a stylesheet.
const frame = (width: number, height: number | undefined, position: Position): CSSProperties => ({
  width,
  height,
  display: 'flex',
  flexDirection: position === 'bottom' ? 'column' : 'row',
  outline: '1px dotted currentColor',
  overflow: 'hidden',
});

const main: CSSProperties = {
  flex: '1 1 0',
  minWidth: 0,
  minHeight: 0,
  padding: 12,
  overflow: 'auto',
};

/** The frame's main content, before or after the panel as its position puts it. */
function Frame({
  position,
  width,
  height,
  panel,
  children,
  ...data
}: {
  position: Position;
  width: number;
  height?: number | undefined;
  panel: ReactNode;
  children: ReactNode;
  'data-lab-frame'?: string;
}) {
  const content = <div style={main}>{children}</div>;
  return (
    <div style={frame(width, height, position)} {...data}>
      {position === 'start' ? panel : content}
      {position === 'start' ? content : panel}
    </div>
  );
}

const people = ['Maria Santos', 'Kenji Watanabe', 'Amara Okafor'];

function MatrixPanel({ position, state }: { position: Position; state: string }) {
  const name = `${requireDefined(position[0]).toUpperCase()}${position.slice(1)} ${state}`;
  return (
    <DockPanel
      label={name}
      position={position}
      defaultExpanded={state === 'expanded'}
      defaultSize={position === 'bottom' ? 120 : 220}
      minSize={position === 'bottom' ? 80 : 160}
    >
      <DockPanelPane id="outline" label={`Outline (${name})`} icon={FolderGlyph}>
        <p>Introduction, Methods, Results.</p>
      </DockPanelPane>
      <DockPanelPane id="people" label={`People (${name})`} icon={UsersGlyph} count={3}>
        <p>{people.join(', ')}</p>
      </DockPanelPane>
      {/* Panes grouped in a fragment are panes like any other (UIC-DOCK-PANEL-1.1). */}
      <>
        <DockPanelPane id="activity" label={`Activity (${name})`} icon={RefreshGlyph} count={128}>
          <p>128 changes this week.</p>
        </DockPanelPane>
        <DockPanelPane id="locked" label={`Locked (${name})`} icon={LockGlyph} isDisabled>
          <p>Unavailable</p>
        </DockPanelPane>
      </>
    </DockPanel>
  );
}

/** Panes for the workspace demos; the search box shows that a hidden pane keeps its state. */
function InspectorPanes() {
  return [
    <DockPanelPane
      key="properties"
      id="properties"
      label="Properties"
      icon={InfoGlyph}
      actions={[
        { id: 'edit', label: 'Edit', icon: ActionEditGlyph, onPress: () => {} },
        {
          id: 'more',
          label: 'More',
          icon: ActionMoreGlyph,
          items: [
            { id: 'rename', label: 'Rename' },
            { id: 'duplicate', label: 'Duplicate' },
          ],
        },
      ]}
    >
      <dl style={{ margin: 0 }}>
        <dt>Size</dt>
        <dd>2.4 MB</dd>
        <dt>Pages</dt>
        <dd>18</dd>
      </dl>
    </DockPanelPane>,
    <DockPanelPane
      key="search"
      id="search"
      label="Search"
      icon={SearchGlyph}
      footer={<small>Searches the open report only.</small>}
    >
      <label>
        Find <input data-lab-input="search" />
      </label>
    </DockPanelPane>,
    <DockPanelPane key="people" id="people" label="People" icon={UsersGlyph} count={3}>
      <ul>
        {people.map((person) => (
          <li key={person}>{person}</li>
        ))}
      </ul>
    </DockPanelPane>,
    <DockPanelPane key="activity" id="activity" label="Activity" icon={RefreshGlyph} count={128}>
      <p>128 changes this week.</p>
    </DockPanelPane>,
    <DockPanelPane
      key="permissions"
      id="permissions"
      label="Permissions"
      icon={LockGlyph}
      isDisabled
    >
      <p>Only owners see permissions.</p>
    </DockPanelPane>,
  ];
}

function Workspace() {
  const [log, setLog] = useState('Nothing yet');
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <LabReadout name="workspace" label="Last change" value={log} />
      <Frame
        position="end"
        width={820}
        height={360}
        data-lab-frame="workspace"
        panel={
          <DockPanel
            label="Inspector"
            persistKey="dock-panel-lab.inspector"
            minMainSize={360}
            onSelectionChange={(key) => setLog(`selected ${key}`)}
            onExpandedChange={(isExpanded) => setLog(isExpanded ? 'expanded' : 'collapsed')}
            onSizeChangeEnd={(size) => setLog(`size ${size}px`)}
          >
            {InspectorPanes()}
          </DockPanel>
        }
      >
        <h3 style={{ marginTop: 0 }}>Quarterly report</h3>
        <p>The main content keeps at least 360 pixels beside the inspector.</p>
        <button type="button">Main action</button>
      </Frame>
    </div>
  );
}

function SwitchWorkspace() {
  const handle = useRef<DockPanelHandle>(null);
  const [storage] = useState(() =>
    createMemoryStorage({ 'A:expanded': 'false', 'B:expanded': 'true' }),
  );
  const [workspace, setWorkspace] = useState('A');
  const [interrupt, setInterrupt] = useState(true);
  const [cancels, setCancels] = useState(0);
  const swap = () => setWorkspace(workspace === 'A' ? 'B' : 'A');
  return (
    <div style={{ display: 'grid', gap: 8 }} data-lab-demo="switch-workspace">
      <div>
        <button type="button" onClick={swap}>
          Switch workspace
        </button>{' '}
        <button
          type="button"
          onClick={() => {
            handle.current?.openPane('notes');
            handle.current?.selectPane('files');
            handle.current?.close();
          }}
        >
          Open Notes, select Files and close
        </button>{' '}
        <Checkbox isSelected={interrupt} onChange={setInterrupt}>
          Switch during next resize
        </Checkbox>
      </div>
      <UiProvider storage={storage}>
        <Frame
          position="end"
          width={640}
          height={250}
          panel={
            <DockPanel
              label="Workspace panel"
              handleRef={handle}
              persistKey={workspace}
              minMainSize={220}
              onSizeChange={() => {
                if (interrupt) {
                  setInterrupt(false);
                  swap();
                }
              }}
              onSizeChangeCancel={() => setCancels((n) => n + 1)}
            >
              <DockPanelPane id="files" label="Files" icon={FolderGlyph}>
                Project files
              </DockPanelPane>
              <DockPanelPane id="notes" label="Notes" icon={InfoGlyph}>
                Project notes
              </DockPanelPane>
            </DockPanel>
          }
        >
          <output>
            Workspace {workspace}, cancelled drags {cancels}
          </output>
        </Frame>
      </UiProvider>
    </div>
  );
}

function Controlled() {
  const [released, setReleased] = useState(false);
  const [selectedKey, setSelectedKey] = useState<Key>('outline');
  const [isExpanded, setExpanded] = useState(true);
  const [size, setSize] = useState(260);
  // The host previews each size, keeps the last ended one, and returns to it on a cancel.
  const [savedSize, setSavedSize] = useState(260);
  const [ends, setEnds] = useState({ end: 0, cancel: 0 });
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <p>
        <button type="button" disabled={released} onClick={() => setSelectedKey('history')}>
          Show history
        </button>{' '}
        <button type="button" disabled={released} onClick={() => setExpanded(!isExpanded)}>
          {isExpanded ? 'Collapse' : 'Expand'} from outside
        </button>{' '}
        <button
          type="button"
          disabled={released}
          onClick={() => {
            setSize(260);
            setSavedSize(260);
          }}
        >
          Reset size
        </button>{' '}
        <button type="button" disabled={released} onClick={() => setReleased(true)}>
          Release control
        </button>{' '}
        <output data-lab-output="controlled">
          {String(selectedKey)}, {isExpanded ? 'expanded' : 'collapsed'}, {size}px
        </output>{' '}
        <output data-lab-output="controlled-ends">
          {ends.end} ends, {ends.cancel} cancels
        </output>
      </p>
      <Frame
        position="start"
        width={720}
        height={300}
        panel={
          <DockPanel
            label="Navigator"
            position="start"
            selectedKey={released ? undefined : selectedKey}
            onSelectionChange={setSelectedKey}
            isExpanded={released ? undefined : isExpanded}
            onExpandedChange={setExpanded}
            size={released ? undefined : size}
            onSizeChange={setSize}
            onSizeChangeEnd={(next) => {
              setSavedSize(next);
              setEnds((current) => ({ ...current, end: current.end + 1 }));
            }}
            onSizeChangeCancel={() => {
              setSize(savedSize);
              setEnds((current) => ({ ...current, cancel: current.cancel + 1 }));
            }}
          >
            <DockPanelPane id="outline" label="Outline" icon={FolderGlyph}>
              <ol>
                <li>Scope</li>
                <li>Requirement 12</li>
                <li>Verification</li>
              </ol>
            </DockPanelPane>
            <DockPanelPane id="history" label="History" icon={CalendarGlyph}>
              <p>Edited yesterday by Kenji Watanabe.</p>
            </DockPanelPane>
          </DockPanel>
        }
      >
        <p>The host holds the selection, the expanded state and the size.</p>
      </Frame>
    </div>
  );
}

function Console() {
  return (
    <Frame
      position="bottom"
      width={640}
      height={320}
      data-lab-frame="console"
      panel={
        <DockPanel label="Console" position="bottom" defaultSize={150} minSize={100} maxSize={240}>
          <DockPanelPane
            id="problems"
            label="Problems"
            icon={WarningGlyph}
            count={12}
            actions={[
              { id: 'refresh', label: 'Refresh', icon: ActionRefreshGlyph, onPress: () => {} },
            ]}
          >
            <p>Line 4: unknown unit “km/hr”.</p>
          </DockPanelPane>
          <DockPanelPane id="output" label="Output" icon={InfoGlyph}>
            <p>Build finished in 2.1 s.</p>
          </DockPanelPane>
        </DockPanel>
      }
    >
      <p>Drag the separator above the console, or focus it and use Up and Down.</p>
    </Frame>
  );
}

function CollapsedByLayout() {
  const [isWide, setWide] = useState(false);
  return (
    <>
      <p>
        <button type="button" onClick={() => setWide(!isWide)}>
          {isWide ? 'Narrow the layout' : 'Widen the layout'}
        </button>
      </p>
      <Frame
        position="end"
        width={isWide ? 800 : 560}
        height={220}
        data-lab-frame="collapse-forced"
        panel={
          <DockPanel label="Outline" collapseBelow={700} resizableWhileCollapsed={false}>
            <DockPanelPane id="headings" label="Headings" icon={HelpGlyph}>
              <p>The headings of the page.</p>
            </DockPanelPane>
          </DockPanel>
        }
      >
        <p>
          Below 700 pixels the page needs the room: the panel stays collapsed and nothing expands
          it. Collapsed, it has no separator to drag.
        </p>
      </Frame>
    </>
  );
}

function Narrow() {
  const handleRef = useRef<DockPanelHandle>(null);
  const [isWide, setWide] = useState(false);
  return (
    <>
      <p>
        <button type="button" onClick={() => setWide(!isWide)}>
          {isWide ? 'Narrow the frame' : 'Widen the frame'}
        </button>
      </p>
      <Frame
        position="end"
        width={isWide ? 800 : 480}
        height={260}
        data-lab-frame="narrow"
        panel={
          <DockPanel
            label="Helper"
            overlayBelow={600}
            handleRef={handleRef}
            railFooter={
              <Button
                size="sm"
                icon={InfoGlyph}
                label="Show tips"
                onPress={() => handleRef.current?.openPane('tips')}
              />
            }
          >
            <DockPanelPane id="tips" label="Tips" icon={HelpGlyph}>
              <p>Press a launcher to open its pane in a drawer.</p>
              <label>
                Tip draft <input />
              </label>
            </DockPanelPane>
            <DockPanelPane id="links" label="Links" icon={LinkGlyph} count={2}>
              <p>Two linked records.</p>
              <Button size="sm" onPress={() => handleRef.current?.openPane('links')}>
                Reveal again
              </Button>
              <label>
                Link draft <input />
              </label>
            </DockPanelPane>
            <DockPanelPane id="history" label="History" icon={CalendarGlyph}>
              {Array.from({ length: 60 }, (_, index) => (
                <p key={index}>Change {index + 1}</p>
              ))}
            </DockPanelPane>
          </DockPanel>
        }
      >
        <p>
          Below 600 pixels the panel keeps only its launchers. The drafts and the scroll position
          survive opening and closing the drawer and widening the frame.
        </p>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <Button size="sm" onPress={() => handleRef.current?.openPane('links')}>
            Reveal links
          </Button>
          <Button size="sm" onPress={() => handleRef.current?.selectPane('tips')}>
            Select tips
          </Button>
          <Button size="sm" onPress={() => handleRef.current?.open()}>
            Open
          </Button>
          <Button size="sm" onPress={() => handleRef.current?.close()}>
            Close
          </Button>
          <Button size="sm" onPress={() => handleRef.current?.toggle()}>
            Toggle
          </Button>
        </div>
      </Frame>
    </>
  );
}

const tasks = ['Import records', 'Check totals', 'Send summary', 'Archive month', 'Plan review'];

/** A frame with no height of its own: the open pane decides how tall the panel is. */
function ContentSized() {
  return (
    <Frame
      position="end"
      width={640}
      data-lab-frame="content-sized"
      panel={
        <DockPanel label="Tasks">
          <DockPanelPane id="tasks" label="Task list" icon={CalendarGlyph}>
            <ul>
              {tasks.map((task) => (
                <li key={task}>{task}</li>
              ))}
            </ul>
            <button type="button">New task</button>
          </DockPanelPane>
        </DockPanel>
      }
    >
      <p>The frame sets no height, so it grows to the open pane.</p>
    </Frame>
  );
}

/** Panes that arrive after the panel mounted: the first one shown stays shown as others come. */
function ArrivingPanes() {
  const [ids, setIds] = useState<readonly string[]>([]);
  const add = (id: string) =>
    setIds((current) => (current.includes(id) ? current : [id, ...current]));
  return (
    <Frame
      position="end"
      width={520}
      height={220}
      data-lab-frame="arriving"
      panel={
        <DockPanel label="Arriving">
          {ids.map((id) => (
            <DockPanelPane key={id} id={id} label={id} icon={FolderGlyph}>
              <label>
                Note <input data-lab-input={id} />
              </label>
            </DockPanelPane>
          ))}
        </DockPanel>
      }
    >
      <p>
        <button type="button" onClick={() => setIds(['Notes', 'Links'])}>
          Load panes
        </button>{' '}
        <button type="button" onClick={() => add('Extra')}>
          Add a pane first
        </button>{' '}
        <button type="button" onClick={() => setIds((current) => [...current].reverse())}>
          Reverse the panes
        </button>
      </p>
    </Frame>
  );
}

/**
 * The page removes or disables the Notes pane one second after a button press, time enough to put
 * focus back in its field: focus moves to the pane shown in its place.
 */
function PaneTakenAway() {
  const [notes, setNotes] = useState<'shown' | 'disabled' | 'removed'>('shown');
  const later = (next: 'disabled' | 'removed') => window.setTimeout(() => setNotes(next), 1000);
  return (
    <Frame
      position="end"
      width={520}
      height={220}
      data-lab-frame="taken-away"
      panel={
        <DockPanel label="Taken away">
          {notes === 'removed' ? null : (
            <DockPanelPane
              id="notes"
              label="Notes"
              icon={FolderGlyph}
              isDisabled={notes === 'disabled'}
            >
              <label>
                Note <input />
              </label>
            </DockPanelPane>
          )}
          <DockPanelPane id="links" label="Links" icon={SearchGlyph}>
            <p>Saved links.</p>
          </DockPanelPane>
        </DockPanel>
      }
    >
      <p>
        <button type="button" onClick={() => later('removed')}>
          Remove Notes in one second
        </button>{' '}
        <button type="button" onClick={() => later('disabled')}>
          Disable Notes in one second
        </button>{' '}
        <button type="button" onClick={() => setNotes('shown')}>
          Restore Notes
        </button>
      </p>
    </Frame>
  );
}

function ChangingLaunchers() {
  const [panes, setPanes] = useState(['Notes', 'Links', 'Files']);
  const [filesDisabled, setFilesDisabled] = useState(false);
  const removeFiles = () =>
    window.setTimeout(
      () => setPanes((current) => current.filter((pane) => pane !== 'Files')),
      1000,
    );
  return (
    <Frame
      position="end"
      width={520}
      height={220}
      data-lab-frame="changing-launchers"
      panel={
        <DockPanel label="Workspace resources" defaultExpanded={false}>
          {panes.map((pane) => (
            <DockPanelPane
              key={pane}
              id={pane}
              label={pane}
              icon={FolderGlyph}
              isDisabled={pane === 'Files' && filesDisabled}
            >
              <p>{pane} content</p>
            </DockPanelPane>
          ))}
        </DockPanel>
      }
    >
      <p>
        <button type="button" onClick={() => setPanes((current) => [...current].reverse())}>
          Reverse launchers
        </button>{' '}
        <button type="button" onClick={removeFiles}>
          Remove Files in one second
        </button>{' '}
        <button type="button" onClick={() => window.setTimeout(() => setFilesDisabled(true), 1000)}>
          Disable Files in one second
        </button>{' '}
        <button
          type="button"
          onClick={() => {
            setPanes(['Files', 'Links', 'Notes']);
            setFilesDisabled(false);
          }}
        >
          Restore Files
        </button>
      </p>
    </Frame>
  );
}

const projects = [
  'Overview',
  'Requirements and acceptance criteria',
  'Open questions',
  'Decisions',
  'Attachments',
  'Change history',
  'Reviewers',
];

/** Many panes with long labels: the tabs scroll freely, and the rail scrolls on a short frame. */
function Overflowing({
  state,
  showEdgeFades,
}: {
  state: 'expanded' | 'collapsed';
  showEdgeFades?: boolean;
}) {
  const name = showEdgeFades ? state : `${state} without fades`;
  return (
    <Frame
      position="end"
      width={560}
      height={state === 'expanded' ? 220 : 180}
      data-lab-frame={showEdgeFades ? `overflow-${state}` : `overflow-${state}-plain`}
      panel={
        <DockPanel
          label={`Project ${name}`}
          defaultExpanded={state === 'expanded'}
          defaultSize={300}
          defaultSelectedKey="Change history"
          showEdgeFades={showEdgeFades}
        >
          {projects.map((name, index) => (
            <DockPanelPane
              key={name}
              id={name}
              label={name}
              icon={index % 2 ? FolderGlyph : InfoGlyph}
              count={index === 1 ? 7 : index === 4 ? 42 : undefined}
              isDisabled={name === 'Decisions'}
            >
              <p>{name}</p>
            </DockPanelPane>
          ))}
        </DockPanel>
      }
    >
      <p>
        {showEdgeFades
          ? 'Wheel over the tabs to scroll them; fades mark the edges that hide tabs, and the selected tab shows clear of them when the panel expands or resizes.'
          : 'By default the selected tab stays in view as the panel resizes.'}
      </p>
    </Frame>
  );
}

/** A collapsed panel whose separator a drag pulls open: it resumes its remembered size. */
function DragToExpand({ rtl }: { rtl: boolean }) {
  const [log, setLog] = useState('Nothing yet');
  const name = rtl ? 'Notes right to left' : 'Notes';
  return (
    <UiProvider locale={rtl ? 'he-IL' : 'en-US'}>
      <div dir={rtl ? 'rtl' : 'ltr'} style={{ display: 'grid', gap: 8 }}>
        <LabReadout name={rtl ? 'drag-rtl' : 'drag'} label="Last change" value={log} />
        <Frame
          position="end"
          width={640}
          height={200}
          data-lab-frame={rtl ? 'drag-rtl' : 'drag'}
          panel={
            <DockPanel
              label={name}
              defaultExpanded={false}
              defaultSize={240}
              minSize={160}
              maxSize={420}
              onExpandedChange={(isExpanded) => setLog(isExpanded ? 'expanded' : 'collapsed')}
              onSizeChangeEnd={(size) => setLog(`ended at ${size}px`)}
              onSizeChangeCancel={() => setLog('cancelled')}
            >
              <DockPanelPane id="notes" label="Notes" icon={FolderGlyph} count={2}>
                <label>
                  Draft <input />
                </label>
              </DockPanelPane>
              <DockPanelPane id="links" label="Links" icon={LinkGlyph}>
                <p>Saved links.</p>
              </DockPanelPane>
            </DockPanel>
          }
        >
          <p>
            Drag the collapsed rail&apos;s inner edge toward the content: the panel expands at its
            remembered 240 pixels and follows the same drag.
          </p>
        </Frame>
      </div>
    </UiProvider>
  );
}

mountLab(
  <>
    <LabSection
      title="User menu"
      description="The signed-in person at the panel's foot. Open, the foot grows upward inside the panel: the menu rises out of it while fading in."
    >
      <UserMenuDemo />
    </LabSection>
    <LabSection
      title="User menu in a short panel"
      description="The menu stays inside the panel and scrolls when the panel is shorter than it."
    >
      <UserMenuDemo short />
    </LabSection>
    <LabSection
      title="User menu in the collapsed rail"
      description="The avatar alone at the end of the rail, named in its tooltip; the location is verified."
    >
      <UserMenuDemo collapsed verified />
    </LabSection>
    <LabSection title="Count appearance overrides">
      <DockPanel label="Count appearances" defaultExpanded={false}>
        <DockPanelPane
          id="quiet-launcher"
          label="Quiet launcher"
          icon={InfoGlyph}
          count={7}
          countVariant="solid"
          launcherCountVariant="subtle"
        >
          Expanded solid, collapsed subtle.
        </DockPanelPane>
      </DockPanel>
    </LabSection>
    <LabSection
      title="Count tones"
      description="Each pane keeps its count tone on its tab and on the collapsed rail."
    >
      <>
        {[true, false].map((expanded) => (
          <DockPanel
            key={String(expanded)}
            label={expanded ? 'Checks expanded' : 'Checks collapsed'}
            defaultExpanded={expanded}
          >
            <DockPanelPane
              id="errors"
              label="Errors"
              icon={WarningGlyph}
              count={3}
              countTone="danger"
            >
              Three errors.
            </DockPanelPane>
            <DockPanelPane
              id="warnings"
              label="Warnings"
              icon={InfoGlyph}
              count={12}
              countTone="warning"
            >
              Twelve warnings.
            </DockPanelPane>
            <DockPanelPane id="notes" label="Notes" icon={ActionEditGlyph} count={4}>
              Four notes, neutral.
            </DockPanelPane>
          </DockPanel>
        ))}
      </>
    </LabSection>
    <LabSection title="Counted list filters">
      <FilterComposition />
    </LabSection>
    <LabSection
      title="Positions and states"
      description="Each position expanded and collapsed. The resize handle has its own fill and a single line along each long edge. Expanded, one strip of tabs sits beside the collapse button; collapsed, a 40 pixel rail of launchers, read bottom to top beside a side edge. Counts above 9 show 9+; the last pane is disabled."
    >
      <StateMatrix
        axes={{ position: ['start', 'end', 'bottom'], state: ['expanded', 'collapsed'] }}
        render={({ position, state }) => (
          <Frame
            position={position}
            width={380}
            height={220}
            panel={<MatrixPanel position={position} state={state} />}
          >
            <p>Main</p>
          </Frame>
        )}
      />
    </LabSection>
    <LabSection
      title="Workspace"
      description="The arrow keys select tabs; the button beside them collapses the panel, and a launcher on the rail expands it again with focus on its tab. Hidden panes stay mounted (type in Search, switch away and back). The selection, expanded state and size persist across reloads."
    >
      <Workspace />
    </LabSection>
    <LabSection
      title="Switch workspaces during a drag"
      description="Drag A’s collapsed separator left and hold until B appears. Switch back to see A still closed. The combined command should finish closed on Files in either workspace."
    >
      <SwitchWorkspace />
    </LabSection>
    <LabSection
      title="Controlled"
      description="The host controls every value; the buttons change them from outside. It previews each size, keeps the size a drag ends at, and returns to it when a drag is cancelled."
    >
      <p>Release control to keep the last accepted selection, size and expansion as local state.</p>
      <Controlled />
    </LabSection>
    <LabSection title="Bottom panel" description="A console docked against the bottom edge.">
      <Console />
    </LabSection>
    <LabSection
      title="Narrow frame and external controls"
      description="Reveal links opens the same pane in either layout. The rail footer opens Tips. Escape closes the drawer and returns focus to the opener. Widen the frame to try the same controls with a docked panel."
    >
      <Narrow />
    </LabSection>
    <LabSection
      title="Collapsed by the layout"
      description="Below collapseBelow the panel stays collapsed, its toggle and launchers disabled, and expands again as it was once the room comes back. With resizableWhileCollapsed off, the collapsed panel has no separator."
    >
      <CollapsedByLayout />
    </LabSection>
    <LabSection
      title="Content-sized host"
      description="A host that sets no height: the docked panel is as tall as its open pane, so the whole list and its button show."
    >
      <ContentSized />
    </LabSection>
    <LabSection
      title="Panes that arrive"
      description="The panel mounts with no panes. Once they load, the first pane shown stays shown, by its id, while a pane is added before it or the panes reverse; only removing it would select another."
    >
      <ArrivingPanes />
    </LabSection>
    <LabSection
      title="A pane taken away"
      description="Press a button, then put focus in the Notes field within a second: when the page removes or disables Notes, focus moves to the Links pane shown in its place instead of being lost."
    >
      <PaneTakenAway />
    </LabSection>
    <LabSection
      title="Changing launchers"
      description="Reverse the launchers, then schedule Files to be removed or disabled and focus Files before the change. Focus moves to the first enabled launcher. Restore Files and activate it to move focus to its tab."
    >
      <ChangingLaunchers />
    </LabSection>
    <LabSection
      title="Overflow"
      description="Seven panes with long labels. Expanded, the tabs scroll freely by wheel or swipe, without snapping or steppers; collapsed, the short rail keeps its labels and scrolls natively. The first two examples enable showEdgeFades. The last uses the default."
    >
      <Overflowing state="expanded" showEdgeFades />
      <Overflowing state="collapsed" showEdgeFades />
      <Overflowing state="expanded" />
    </LabSection>
    <LabSection
      title="Drag to expand"
      description="The collapsed rail's separator stays draggable: one drag expands the panel and keeps resizing it. Keyboard users expand with the button above the launchers instead, so the collapsed separator stays out of the tab order."
    >
      <DragToExpand rtl={false} />
      <DragToExpand rtl />
    </LabSection>
  </>,
);
