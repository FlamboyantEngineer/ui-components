import { Button } from '../../src/components/button/button.js';
import {
  ToolbarRow,
  ToolbarRowGroup,
  ToolbarRowSeparator,
} from '../../src/components/toolbar-row/toolbar-row.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import {
  AttachedGroups,
  LoadingToolbar,
  PresentationChanges,
  ToolbarAlignment,
  ToolbarEdgeFades,
  ToolbarOverflow,
  ToolbarPickers,
  ToolbarScrollButtons,
} from './toolbar-row-cases.js';
import { ToolbarRightToLeft } from './toolbar-row-direction-cases.js';
import { ToolbarMenuSections } from './toolbar-row-menu-cases.js';
import { ToolbarPresses } from './toolbar-row-press-cases.js';

const frameStyle = (width: number) => ({ width });

mountLab(
  <>
    <LabSection
      title="Toolbar row"
      description="Roles against variants. The toolbar role moves focus with the arrow keys."
    >
      <StateMatrix
        axes={{ role: ['toolbar', 'group', 'none'], variant: ['plain', 'surface'] }}
        render={({ role, variant }) => (
          <div style={frameStyle(300)}>
            <ToolbarRow
              role={role}
              variant={variant}
              {...(role === 'none' ? {} : { 'aria-label': `Fruit actions ${role} ${variant}` })}
            >
              <button type="button">Peel</button>
              <button type="button">Slice</button>
              <button type="button">Juice</button>
            </ToolbarRow>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Edge strip"
      description="variant edge draws the row as a strip along the top edge of the view under it, from side to side with a line below; the view starts right under it."
    >
      <div
        data-lab-demo="edge-strip"
        style={{
          width: 420,
          border: '1px solid var(--ref-border)',
          borderRadius: 'var(--ref-radius)',
          overflow: 'hidden',
        }}
      >
        <ToolbarRow variant="edge" aria-label="View tools" justify="start">
          <Button size="sm" variant="ghost">
            Fit
          </Button>
          <Button size="sm" variant="ghost">
            Zoom in
          </Button>
          <Button size="sm" variant="ghost">
            Zoom out
          </Button>
        </ToolbarRow>
        <div style={{ blockSize: 120, padding: 12 }}>The view under the strip.</div>
      </div>
    </LabSection>
    <LabSection
      title="Toolbar orientation and groups"
      description="Horizontal and vertical rows of named groups split by separators. A vertical toolbar moves focus with Up and Down."
    >
      <StateMatrix
        axes={{ orientation: ['horizontal', 'vertical'], role: ['toolbar', 'group'] }}
        render={({ orientation, role }) => (
          <div style={frameStyle(orientation === 'vertical' ? 120 : 340)}>
            <ToolbarRow
              role={role}
              orientation={orientation}
              justify="start"
              aria-label={`Kitchen tools ${orientation} ${role}`}
            >
              <ToolbarRowGroup aria-label={`Knives ${orientation} ${role}`}>
                <button type="button">Peel</button>
                <button type="button">Slice</button>
              </ToolbarRowGroup>
              <ToolbarRowSeparator />
              <ToolbarRowGroup aria-label={`Machines ${orientation} ${role}`}>
                <button type="button">Juice</button>
              </ToolbarRowGroup>
            </ToolbarRow>
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="Toolbar overflow"
      description="In a 240px host: wrap flows the tools and their groups onto more rows, scroll keeps one row that scrolls between edge buttons, none keeps one row and leaves overflow to the caller."
    >
      <ToolbarOverflow />
    </LabSection>
    <LabSection
      title="Presses beside the edge fades"
      description="Scroll the actions, then press one under a fade: it stays still until the press ends, whichever action had focus before. Focus from the keyboard or from code still scrolls an action clear of the fades, and Tab from the note returns to the action used last."
    >
      <ToolbarPresses />
    </LabSection>
    <ToolbarMenuSections />
    <LabSection title="Scroll alignment">
      <ToolbarAlignment />
    </LabSection>
    <LabSection title="Scroll buttons">
      <ToolbarScrollButtons />
    </LabSection>
    <LabSection
      title="Toolbar edge fades"
      description="The fades=on example enables showEdgeFades. Each fade sits under the chevron at an edge that hides tools."
    >
      <ToolbarEdgeFades />
    </LabSection>
    <LabSection
      title="Presentation changes keep drafts"
      description="Type in the notes and the search, then toggle the dividers, cycle the toolbar's overflow or turn it vertical: the drafts and the focus stay, since only the presentation changes."
    >
      <PresentationChanges />
    </LabSection>
    <LabSection
      title="Attached toolbar groups"
      description="An attached group joins its tools into one segmented run; each tool stays a toolbar stop."
    >
      <AttachedGroups />
    </LabSection>
    <LabSection
      title="Pickers in a toolbar"
      description="Left and Right walk the row past a select and a native select without changing them; Enter, Space or Down open the list, the only place the value changes."
    >
      <ToolbarPickers />
    </LabSection>
    <LabSection
      title="Text field on a right-to-left page"
      description="Left moves the caret towards the end of the Hebrew text, then on to the tool on the left; Right moves it towards the start, then on to the tool on the right."
    >
      <ToolbarRightToLeft />
    </LabSection>
    <LabSection
      title="Loading toolbar"
      description="While the editor starts, the row keeps its place but is not painted and its tools are inert, so the text below never moves."
    >
      <LoadingToolbar />
    </LabSection>
  </>,
);
