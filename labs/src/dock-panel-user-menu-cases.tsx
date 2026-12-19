import { type CSSProperties, useState } from 'react';
import { Badge } from '../../src/components/badge/badge.js';
import {
  type AppearanceMode,
  DockPanel,
  DockPanelPane,
  DockPanelUserAppearance,
  DockPanelUserMenu,
} from '../../src/components/dock-panel/index.js';
import { Stack } from '../../src/components/layout/layout.js';
import { MenuItem, MenuSection } from '../../src/components/menu/menu.js';
import {
  BellGlyph,
  BookOpenGlyph,
  BugGlyph,
  FolderGlyph,
  MapPinGlyph,
  SearchGlyph,
  SettingsGlyph,
  SignOutGlyph,
  WrenchGlyph,
} from '../../src/core/glyphs.js';

// Lab-only frame: a start panel beside the main content, tall enough to open the menu above the foot.
const frame: CSSProperties = {
  width: 720,
  height: 460,
  display: 'flex',
  outline: '1px dotted currentColor',
  overflow: 'hidden',
};

const main: CSSProperties = { flex: '1 1 0', minWidth: 0, padding: 12 };

interface UserMenuDemoProps {
  /** Whether the panel starts as its collapsed rail. */
  collapsed?: boolean;
  /** Whether the person's location is verified, which puts a flag on the avatar. */
  verified?: boolean;
  /** A frame shorter than the menu, which then scrolls inside the panel. */
  short?: boolean;
}

/** The person's menu, as an application's navigation panel offers it. */
function PersonMenu({ verified }: { verified: boolean }) {
  const [appearance, setAppearance] = useState<AppearanceMode>('system');
  const [last, setLast] = useState('');
  return (
    <DockPanelUserMenu
      name="Maria Santos"
      description="Engineer"
      avatarBadge={<span aria-hidden>{verified ? '🇨🇦' : '--'}</span>}
      onAction={(key) => setLast(String(key))}
      data-last-action={last}
    >
      <MenuSection
        id="main"
        title={
          <Stack space="xs">
            <strong>Maria Santos</strong>
            {verified ? <span>🇨🇦 Location: Canada</span> : null}
          </Stack>
        }
      >
        {verified ? null : (
          <MenuItem id="set-location" icon={MapPinGlyph}>
            Location not verified
          </MenuItem>
        )}
        <MenuItem
          id="notifications"
          icon={BellGlyph}
          textValue="Notifications"
          trailing={<Badge count={3} max={9} size="sm" tone="info" variant="solid" aria-hidden />}
        >
          Notifications
        </MenuItem>
        <MenuItem id="administration" icon={WrenchGlyph}>
          Administration
        </MenuItem>
        <MenuItem id="documentation" icon={BookOpenGlyph}>
          Documentation
        </MenuItem>
        <MenuItem id="bug-report" icon={BugGlyph}>
          File a Bug Report
        </MenuItem>
      </MenuSection>
      <MenuSection
        id="account"
        title={<DockPanelUserAppearance value={appearance} onChange={setAppearance} />}
      >
        <MenuItem id="settings" icon={SettingsGlyph}>
          Settings
        </MenuItem>
        <MenuItem id="sign-out" icon={SignOutGlyph}>
          Logout
        </MenuItem>
      </MenuSection>
    </DockPanelUserMenu>
  );
}

/** A navigation panel at the start edge with the signed-in person's menu at its foot. */
export function UserMenuDemo({
  collapsed = false,
  verified = false,
  short = false,
}: UserMenuDemoProps) {
  const name = short ? 'user-menu-short' : collapsed ? 'user-menu-collapsed' : 'user-menu';
  return (
    <div style={short ? { ...frame, height: 260 } : frame} data-lab-frame={name}>
      <DockPanel
        label={short ? 'Navigation (short)' : collapsed ? 'Navigation (rail)' : 'Navigation'}
        position="start"
        defaultExpanded={!collapsed}
        defaultSize={260}
        minSize={200}
        userMenu={<PersonMenu verified={verified} />}
      >
        <DockPanelPane id="projects" label="Projects" icon={FolderGlyph}>
          <p>Bridge study, Harbour survey, Library renovation.</p>
        </DockPanelPane>
        <DockPanelPane id="search" label="Search" icon={SearchGlyph}>
          <p>Search the workspace.</p>
        </DockPanelPane>
      </DockPanel>
      <div style={main}>
        <p>Main content.</p>
      </div>
    </div>
  );
}
