import { type CSSProperties, useMemo, useState } from 'react';
import {
  DockPanel,
  DockPanelPane,
  DockPanelSegment,
} from '../../src/components/dock-panel/dock-panel.js';
import {
  createGitLogSource,
  GitGraph,
  type GitGraphCommit,
  readGitLog,
  useGitGraphController,
} from '../../src/components/git-graph/index.js';
import { FolderGlyph, SearchGlyph, UsersGlyph } from '../../src/core/glyphs.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { createSampleRunner, readSampleLog, sampleRepositories } from './git-graph-samples.js';
import { LabReadout } from './lab-output.js';

// Lab-only frames so the graph's container is visible with or without a stylesheet.
const frame = (width: number, height: number): CSSProperties => ({
  width,
  height,
  display: 'flex',
  flexDirection: 'column',
  outline: '1px dotted currentColor',
  overflow: 'hidden',
});

/** Each card links to the commit's page on the sample remote. */
const linkCommit = ({ hash }: GitGraphCommit) => ({
  href: `https://example.com/app/commit/${hash}`,
  label: 'Open on example.com',
});

const linear = readGitLog(readSampleLog('handbook'));
const busy = readGitLog(readSampleLog('app'));

function useSampleController() {
  const source = useMemo(() => createGitLogSource(createSampleRunner()), []);
  return useGitGraphController({ source, repositories: sampleRepositories });
}

function OnPage() {
  const graph = useSampleController();
  const [opened, setOpened] = useState<GitGraphCommit | null>(null);
  return (
    <div data-lab-demo="page" style={{ display: 'grid', gap: 8 }}>
      <div style={frame(760, 460)}>
        <GitGraph
          label="History of the app"
          {...graph}
          onCommitAction={setOpened}
          getCommitLink={linkCommit}
        />
      </div>
      <LabReadout name="opened" label="Opened commit" value={opened ? opened.subject : 'none'} />
    </div>
  );
}

function InDock() {
  const graph = useSampleController();
  return (
    <div data-lab-demo="dock" style={{ ...frame(980, 620), flexDirection: 'row' }}>
      <div style={{ flex: '1 1 0', padding: 12 }}>
        <p style={{ margin: 0 }}>The page beside the panel.</p>
      </div>
      <DockPanel
        label="Workspace"
        defaultSize={420}
        maxSize={720}
        segment={
          <DockPanelSegment label="Graph" defaultSize={300}>
            <GitGraph label="Commit graph" {...graph} getCommitLink={linkCommit} />
          </DockPanelSegment>
        }
      >
        <DockPanelPane id="files" label="Files" icon={FolderGlyph}>
          <ul style={{ margin: 0 }}>
            <li>README.md</li>
            <li>src/index.ts</li>
            <li>src/search.ts</li>
          </ul>
        </DockPanelPane>
        <DockPanelPane id="search" label="Search" icon={SearchGlyph}>
          <p>Search the workspace.</p>
        </DockPanelPane>
        <DockPanelPane id="people" label="People" icon={UsersGlyph}>
          <p>Maria Santos, Kenji Watanabe, Amara Okafor</p>
        </DockPanelPane>
      </DockPanel>
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Many branches"
      description="Branches fork from and merge into each other, and the log arrives out of order: the graph orders it. Pick the repository and the branch from the toolbar; the archive repository fails to read. Hover or focus a row for its card, with the contributors and the hash to copy."
    >
      <OnPage />
    </LabSection>
    <LabSection
      title="One branch"
      description="A linear history drawn from commits the host passes directly, with tags and a remote branch."
    >
      <div data-lab-demo="linear" style={frame(560, 300)}>
        <GitGraph label="History of the handbook" commits={linear} />
      </div>
    </LabSection>
    <LabSection
      title="In the dock panel"
      description="The graph's default home: a segment at the foot of the dock panel, under the panes. Drag its top edge to resize it; it does not collapse."
    >
      <InDock />
    </LabSection>
    <LabSection title="States">
      <StateMatrix
        axes={{ state: ['loading', 'failed', 'empty', 'ready'] as const }}
        render={({ state }) => (
          <div style={frame(420, 160)}>
            <GitGraph
              label={`Graph ${state}`}
              commits={state === 'ready' ? busy.slice(-4) : []}
              isLoading={state === 'loading'}
              isFailed={state === 'failed'}
              branches={[{ name: 'main', kind: 'branch', isCurrent: true }]}
              branch="main"
              onBranchChange={() => {}}
              onRefresh={() => {}}
            />
          </div>
        )}
      />
    </LabSection>
  </>,
);
