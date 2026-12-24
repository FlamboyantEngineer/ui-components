import { useEffect, useRef, useState } from 'react';

import { Banner } from '../../src/components/banner/banner.js';
import { Button } from '../../src/components/button/button.js';
import { RestoreGlyph } from '../../src/core/glyphs.js';
import type { Tone } from '../../src/core/props.js';
import { useEnterExit } from '../../src/utils/use-enter-exit.js';
import { LabSection, mountLab, StateMatrix } from './chrome/index.js';
import { LabReadout } from './lab-output.js';

const tones: Tone[] = ['neutral', 'info', 'success', 'warning', 'danger'];
const messages: Record<Tone, string> = {
  neutral: 'Viewing a copy from Tuesday.',
  info: 'A new version is available.',
  success: 'All changes saved.',
  warning: 'The template changed since this file was created.',
  danger: 'Could not save. Check your connection.',
};

function EnterExitDemo() {
  const [isOpen, setOpen] = useState(false);
  const [repeats, setRepeats] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const { isMounted, isEntering, isExiting } = useEnterExit(ref, isOpen);
  useEffect(() => {
    const banner = ref.current;
    if (!isMounted || !repeats || !banner) return undefined;
    if (banner.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return undefined;
    const animation = banner.animate(
      { filter: ['brightness(1)', 'brightness(1.06)'] },
      {
        duration: 1200,
        direction: 'alternate',
        iterations: Infinity,
      },
    );
    return () => animation.cancel();
  }, [isMounted, repeats]);
  return (
    <div data-lab-demo="enter-exit">
      <Button size="sm" onPress={() => setOpen((open) => !open)}>
        {isOpen ? 'Hide notice' : 'Show notice'}
      </Button>
      <Button
        size="sm"
        variant="tertiary"
        isSelected={repeats}
        onPress={() => setRepeats(!repeats)}
      >
        Repeat pulse
      </Button>
      {isMounted ? (
        <Banner
          ref={ref}
          tone="success"
          description="Report.pdf uploaded."
          isEntering={isEntering}
          isExiting={isExiting}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function AutoFocusDemo() {
  const [failed, setFailed] = useState(false);
  return (
    <div data-lab-demo="auto-focus">
      <Button size="sm" onPress={() => setFailed(true)}>
        Save recipe
      </Button>
      {failed ? (
        <Banner
          autoFocus
          tone="danger"
          title="Save failed"
          description="The recipe could not be saved."
          actions={
            <Button size="sm" onPress={() => setFailed(false)}>
              Try again
            </Button>
          }
        />
      ) : null}
    </div>
  );
}

function LiveDemo() {
  const [tone, setTone] = useState<Tone>('info');
  const [dismissed, setDismissed] = useState(0);
  const [visible, setVisible] = useState(true);
  return (
    <div>
      <p>
        {tones.map((next) => (
          <Button
            key={next}
            size="sm"
            isSelected={next === tone}
            data-lab-tone={next}
            onPress={() => setTone(next)}
          >
            {next}
          </Button>
        ))}{' '}
        <Button
          size="sm"
          variant="tertiary"
          data-lab-action="restore"
          onPress={() => setVisible(true)}
        >
          Show again
        </Button>
      </p>
      <Banner
        data-lab-banner="live"
        tone={tone}
        title={tone === 'danger' ? 'Save failed' : undefined}
        description={messages[tone]}
        hidden={!visible}
        actions={
          tone === 'danger' ? (
            <Button size="sm" onPress={() => setTone('success')}>
              Try again
            </Button>
          ) : null
        }
        closeLabel="Dismiss the save message"
        onClose={() => {
          setDismissed((count) => count + 1);
          setVisible(false);
        }}
      />
      <LabReadout name="dismissed" label="Dismissed" value={dismissed} />
    </div>
  );
}

mountLab(
  <>
    <LabSection
      title="Tones and content"
      description="Danger banners are assertive alerts; every other tone is a polite status."
    >
      <StateMatrix
        axes={{
          tone: tones,
          content: ['description', 'title and description', 'actions and dismiss'],
        }}
        render={({ tone, content }) => (
          <div style={{ width: 320 }}>
            <Banner
              tone={tone}
              title={content === 'description' ? undefined : 'Heads up'}
              description={messages[tone]}
              actions={
                content === 'actions and dismiss' ? (
                  <Button size="sm" variant="tertiary">
                    Details
                  </Button>
                ) : null
              }
              onClose={content === 'actions and dismiss' ? () => {} : undefined}
            />
          </div>
        )}
      />
    </LabSection>
    <LabSection
      title="States and presentation"
      description="Pending replaces the glyph with a spinner; exiting fades before removal; inline banners sit inside text."
    >
      <StateMatrix
        axes={{
          state: ['default', 'pending', 'exiting', 'no icon', 'custom icon'],
          presentation: ['block', 'inline'],
        }}
        render={({ state, presentation }) => {
          const banner = (
            <Banner
              tone="info"
              inline={presentation === 'inline'}
              description="Syncing changes"
              isPending={state === 'pending'}
              isExiting={state === 'exiting'}
              {...(state === 'no icon' ? { icon: null } : {})}
              {...(state === 'custom icon' ? { icon: RestoreGlyph } : {})}
            />
          );
          return presentation === 'inline' ? <p>Status: {banner} for Report.pdf</p> : banner;
        }}
      />
    </LabSection>
    <LabSection
      title="Enter and exit"
      description="Show or hide the notice to play its finite transition. Enable Repeat pulse to see the notice leave while a repeating animation is still running."
    >
      <EnterExitDemo />
    </LabSection>
    <LabSection
      title="Focus on mount"
      description="A critical banner shown with autoFocus takes keyboard focus once, so the next Tab reaches its actions."
    >
      <AutoFocusDemo />
    </LabSection>
    <LabSection
      title="Live updates"
      description="Switch tones on one mounted banner: its role and urgency follow the tone. Dismiss hides it until shown again."
    >
      <LiveDemo />
    </LabSection>
  </>,
);
