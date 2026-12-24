import { useState } from 'react';
import { Button } from '../../src/components/button/button.js';
import { ContextMenuTrigger } from '../../src/components/context-menu/index.js';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
  SubmenuTrigger,
} from '../../src/components/menu/index.js';
import { LabOutput } from './lab-output.js';

export function ComposedContextMenu() {
  const [showGrid, setShowGrid] = useState(false);
  const [exported, setExported] = useState('None');
  return (
    <>
      <ContextMenuTrigger aria-label="Canvas actions">
        <Button variant="secondary">Canvas target</Button>
        <Menu>
          <MenuSection title="Canvas">
            <MenuItem id="grid" isSelected={showGrid} onAction={() => setShowGrid(!showGrid)}>
              Show grid
            </MenuItem>
          </MenuSection>
          <MenuSeparator />
          <SubmenuTrigger>
            <MenuItem id="export">Export</MenuItem>
            <MenuPopover>
              <Menu>
                <MenuItem id="svg" onAction={() => setExported('SVG')}>
                  SVG
                </MenuItem>
                <MenuItem id="png" onAction={() => setExported('PNG')}>
                  PNG
                </MenuItem>
              </Menu>
            </MenuPopover>
          </SubmenuTrigger>
        </Menu>
      </ContextMenuTrigger>
      <LabOutput name="Export format">{exported}</LabOutput>
    </>
  );
}
