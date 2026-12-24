import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFrameRealm } from '../../test/frame-realm.js';
import { ResizeObserverStub } from '../../test/observers.js';
import { observeMutations, observeSizes } from './observe-changes.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('observing changes from an effect', () => {
  it('UIC-MEASUREMENT-1.1 reports the mutations of each target until it is stopped', async () => {
    const [first, second] = [document.createElement('p'), document.createElement('p')];
    const changed: Node[] = [];
    const stop = observeMutations([first, second], { childList: true }, (records) => {
      changed.push(...records.map((record) => record.target));
    });
    first.append('a');
    second.append('b');
    await Promise.resolve();
    expect(changed).toEqual([first, second]);
    stop();
    first.append('c');
    await Promise.resolve();
    expect(changed).toEqual([first, second]);
  });

  it('UIC-MEASUREMENT-1.1 takes the observer from the window that draws the elements', () => {
    const observed: Element[] = [];
    let stopped = 0;
    class FrameObserver extends ResizeObserverStub {
      override observe(target: Element) {
        observed.push(target);
      }
      override disconnect() {
        stopped += 1;
      }
    }
    const realm = createFrameRealm();
    Object.assign(realm, { ResizeObserver: FrameObserver });
    const element = realm.document.createElement('div');
    const stop = observeSizes([element], () => undefined);
    expect(observed).toEqual([element]);
    stop();
    expect(stopped).toBe(1);
  });

  it('UIC-MEASUREMENT-1.1 runs nothing without a target or an observer', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const onResize = vi.fn();
    observeSizes([], onResize)();
    observeSizes([document.createElement('div')], onResize)();
    expect(onResize).not.toHaveBeenCalled();
  });
});
