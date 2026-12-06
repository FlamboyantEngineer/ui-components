import { TruncationTooltip } from '../../src/components/tooltip/index.js';
import { LabSection, StateMatrix } from './chrome/index.js';
import { TruncationTooltipCoverageSections } from './truncation-tooltip-coverage-cases.js';

const longText = 'Quarterly report for the northern region, final edition.pdf';
const shortText = 'Report.pdf';

export function TooltipTruncationCases() {
  return (
    <div data-lab-family="truncation-tooltip">
      <LabSection
        title="Cut and whole text"
        description="Each in a 160px column. Rest the pointer on cut text to see it whole; whole text shows nothing."
      >
        <StateMatrix
          axes={{ text: ['cut', 'whole'], holder: ['plain', 'link'] }}
          render={({ text, holder }) => {
            const label = (
              <TruncationTooltip data-lab-text={text}>
                {text === 'cut' ? longText : shortText}
              </TruncationTooltip>
            );
            return (
              <div style={{ width: 160 }}>
                {holder === 'link' ? <a href={`#${text}`}>{label}</a> : label}
              </div>
            );
          }}
        />
      </LabSection>
      <LabSection
        title="Placement"
        description="A tooltip that prefers the side below the text, in a 160px column."
      >
        <div style={{ width: 160 }}>
          <TruncationTooltip placement="bottom" data-lab-text="below">
            {longText}
          </TruncationTooltip>
        </div>
      </LabSection>
      <LabSection
        title="Show more and less"
        description="Expandable text in a 200px column: Show more reveals cut text whole in place, Show less cuts it again. Text that fits draws no control."
      >
        <StateMatrix
          axes={{ expandable: ['cut', 'whole'] }}
          render={({ expandable }) => (
            <div style={{ width: 200 }}>
              <TruncationTooltip isExpandable data-lab-text={`expandable ${expandable}`}>
                {expandable === 'cut'
                  ? 'Simmer the tomatoes with garlic and basil for twenty minutes, then season to taste.'
                  : shortText}
              </TruncationTooltip>
            </div>
          )}
        />
      </LabSection>
      <LabSection
        title="A link inside the text"
        description="The cut text is a link with an id; the tooltip shows its text only, so the page keeps one link and one id."
      >
        <div style={{ width: 160 }}>
          <TruncationTooltip data-lab-text="inner link">
            <a id="lab-inner-link" href="#inner-link">
              {longText}
            </a>
          </TruncationTooltip>
        </div>
      </LabSection>
      <LabSection
        title="Beside a text field"
        description="Focus the note, rest the pointer on the cut name, then type with an input method: Escape while composing cancels the composition and leaves the hint open; Escape after it closes the hint and keeps focus in the note."
      >
        <div style={{ width: 160 }}>
          <TruncationTooltip>{longText}</TruncationTooltip>
        </div>
        <input aria-label="Note" />
      </LabSection>
      <TruncationTooltipCoverageSections />
    </div>
  );
}
