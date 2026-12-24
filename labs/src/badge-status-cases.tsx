import { useState } from 'react';
import { Badge } from '../../src/components/badge/index.js';
import { Banner } from '../../src/components/banner/banner.js';
import { Button } from '../../src/components/button/button.js';
import { InlineError } from '../../src/components/inline-error/inline-error.js';
import { LabSection, StateMatrix } from './chrome/index.js';

const services = [
  { name: 'Recipe search', tone: 'success', label: 'Running' },
  { name: 'Image upload', tone: 'warning', label: 'Slow responses' },
  { name: 'Weekly digest', tone: 'info', label: 'Sending', isPending: true },
  { name: 'Old archive', tone: 'danger', label: 'Stopped' },
] as const;

function Deployment() {
  const [isDeploying, setDeploying] = useState(false);
  return (
    <div data-lab-demo="deployment">
      <p>
        <Button size="sm" onPress={() => setDeploying(!isDeploying)}>
          {isDeploying ? 'Finish deployment' : 'Start deployment'}
        </Button>
      </p>
      <Badge
        variant="status"
        bare
        tone={isDeploying ? 'info' : 'success'}
        isPending={isDeploying}
        announce={false}
      >
        {isDeploying ? 'Deploying' : 'Live'}
      </Badge>
      {/* One pending flag drives every feedback primitive the same way. */}
      <Banner
        tone="info"
        isPending={isDeploying}
        title={isDeploying ? 'Deployment running' : 'Deployment finished'}
      />
      <InlineError tone="success" isPending={isDeploying}>
        {isDeploying ? 'Checking the release' : 'The release passed its checks'}
      </InlineError>
    </div>
  );
}

export function BadgeStatusCases() {
  return (
    <>
      <LabSection
        title="Presence"
        description="Each presence state with the provider's word for it, and with a label of its own."
      >
        <StateMatrix
          axes={{ status: ['active', 'away', 'busy', 'idle'], label: ['default', 'custom'] }}
          render={({ status, label }) => (
            <Badge variant="status" bare status={status} announce={false}>
              {label === 'custom' ? `Jon Berg, ${status}` : null}
            </Badge>
          )}
        />
      </LabSection>
      <LabSection
        title="Pending"
        description="A status still in progress pulses its dot; the label says so."
      >
        <StateMatrix
          axes={{ pending: ['still', 'pending'] }}
          render={({ pending }) => (
            <Badge variant="status" tone="info" isPending={pending === 'pending'} announce={false}>
              {pending === 'pending' ? 'Deploying' : 'Scheduled'}
            </Badge>
          )}
        />
        <Deployment />
      </LabSection>
      <LabSection
        title="Services"
        description="Bare statuses in a list of services, beside their names."
      >
        <ul data-lab-demo="services">
          {services.map((service) => (
            <li key={service.name}>
              {service.name}:{' '}
              <Badge
                variant="status"
                bare
                tone={service.tone}
                isPending={'isPending' in service ? service.isPending : false}
                announce={false}
              >
                {service.label}
              </Badge>
            </li>
          ))}
        </ul>
      </LabSection>
    </>
  );
}
