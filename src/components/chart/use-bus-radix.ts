'use client';

// The radix each bus channel writes its values in, kept by channel id, and the axis menu entries
// that change it (specs/CHART.md, UIC-CHART-18.5).

import { useState } from 'react';
import type { Key } from '../../core/props.js';
import type { TextOfModules } from '../../core/strings.js';
import type { dashboardStrings } from '../../core/strings/index.js';
import { toKeyIdentity } from '../../utils/to-key-identity.js';
import type { MenuEntry } from '../menu/menu.js';
import type { LinkedChartChannel } from './linked-channel.js';
import { channelTitle } from './linked-model.js';
import { type LinkedChartRadix, radixes } from './linked-states.js';

type Chosen = ReadonlyMap<Key, LinkedChartRadix>;

/** Reads and sets a bus's radix: the host's, else the reader's choice, else its default. */
export interface BusRadixes {
  /** The reader's choices, by channel id, so a channel added or removed moves no other's. */
  chosen: Chosen;
  radixOf: (channel: LinkedChartChannel) => LinkedChartRadix;
  setRadix: (channel: LinkedChartChannel, radix: LinkedChartRadix) => void;
}

const readRadix = (chosen: Chosen, { id, bus }: LinkedChartChannel): LinkedChartRadix =>
  bus?.radix ?? chosen.get(id) ?? bus?.defaultRadix ?? 'hex';

/** Each bus lane with the radix it writes in; other lanes as they are. */
export function applyRadixes<T extends { channel: LinkedChartChannel; radix: LinkedChartRadix }>(
  lanes: readonly T[],
  chosen: Chosen,
): T[] {
  return lanes.map((lane) => {
    const radix = readRadix(chosen, lane.channel);
    return lane.channel.bus && radix !== lane.radix ? { ...lane, radix } : lane;
  });
}

export function useBusRadixes(): BusRadixes {
  const [chosen, setChosen] = useState<Chosen>(() => new Map());
  return {
    chosen,
    radixOf: (channel) => readRadix(chosen, channel),
    setRadix: ({ id, bus }, radix) => {
      if (bus?.radix === undefined) setChosen((previous) => new Map(previous).set(id, radix));
      bus?.onRadixChange?.(radix);
    },
  };
}

type Strings = TextOfModules<[typeof dashboardStrings]>;

/** A bus's radix choices, one of them selected, or none for another channel. */
export function radixEntries(
  channel: LinkedChartChannel,
  bus: BusRadixes,
  s: Strings,
): MenuEntry[] {
  if (!channel.bus) return [];
  const id = 'radix:' + toKeyIdentity(channel.id);
  return [
    {
      type: 'section',
      id,
      'aria-label': s.chartRadixes,
      selectionMode: 'single',
      disallowEmptySelection: true,
      selectedKeys: [bus.radixOf(channel)],
      onSelectionChange: (keys) => {
        const [radix] = keys === 'all' ? [] : [...keys];
        const next = radixes.find((r) => r === radix);
        if (next) bus.setRadix(channel, next);
      },
      items: radixes.map((radix) => ({ id: radix, label: s.chartRadix(radix) })),
    },
  ];
}

/** The keyboard plot menu's radix choices: a submenu for each bus the plot draws. */
export function radixMenu(
  channels: readonly LinkedChartChannel[],
  bus: BusRadixes,
  s: Strings,
): MenuEntry[] {
  return channels.flatMap((channel) =>
    channel.bus
      ? [
          {
            id: 'radix-menu:' + toKeyIdentity(channel.id),
            label: channelTitle(channel),
            items: radixEntries(channel, bus, s),
          },
        ]
      : [],
  );
}
