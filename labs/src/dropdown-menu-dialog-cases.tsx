import { Button } from '../../src/components/button/button.js';
import { Dialog, DialogTrigger } from '../../src/components/dialog/index.js';
import { DropdownMenu } from '../../src/components/dropdown-menu/index.js';
import {
  Menu,
  MenuItem,
  MenuPopover,
  MenuSection,
  MenuSeparator,
  SubmenuTrigger,
} from '../../src/components/menu/index.js';

/** A menu of parts, with a choice and a submenu of its own, inside a dialog. */
export function DropdownMenuInDialog() {
  return (
    <DialogTrigger>
      <Button variant="secondary">Open workspace settings</Button>
      <Dialog title="Workspace settings" showCloseButton>
        <DropdownMenu
          label="View settings"
          selectionMode="single"
          defaultSelectedKeys={['comfortable']}
        >
          <MenuSection title="Density">
            <MenuItem id="comfortable">Comfortable</MenuItem>
            <MenuItem id="compact">Compact</MenuItem>
          </MenuSection>
          <MenuSeparator />
          <SubmenuTrigger>
            <MenuItem id="more">More views</MenuItem>
            <MenuPopover>
              <Menu selectionMode="single" defaultSelectedKeys={['list']}>
                <MenuItem id="list">List</MenuItem>
                <MenuItem id="timeline">Timeline</MenuItem>
              </Menu>
            </MenuPopover>
          </SubmenuTrigger>
        </DropdownMenu>
      </Dialog>
    </DialogTrigger>
  );
}
