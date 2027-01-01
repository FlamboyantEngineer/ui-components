import { Cluster } from '../../src/components/layout/layout.js';
import { StatusDot } from '../../src/components/status-dot/index.js';
import { LabSection, mountLab } from './chrome/index.js';

const tones = ['neutral', 'info', 'success', 'warning', 'danger'] as const;

function StatusDotLab() {
  return (
    <>
      <LabSection
        title="Tones"
        description="The dot a tab or a tree row draws for a state, such as unsaved changes. Its words name it and show as its tooltip."
      >
        <Cluster space="lg" data-lab-demo="tones">
          {tones.map((tone) => (
            <Cluster key={tone} space="xs">
              <StatusDot tone={tone} description={`${tone} status`} />
              <span>{tone}</span>
            </Cluster>
          ))}
        </Cluster>
      </LabSection>
      <LabSection title="Beside text" description="Lined up with the middle of the words it marks.">
        <Cluster space="xs" data-lab-demo="beside-text">
          <StatusDot tone="warning" description="Unsaved changes" />
          <span>report-draft.md</span>
        </Cluster>
      </LabSection>
    </>
  );
}

mountLab(<StatusDotLab />);
