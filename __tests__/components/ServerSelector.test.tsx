import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Modal, Text, TextInput } from 'react-native';
import type { ExitNodeRegion } from '../../src/model/exitNode';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const stub = ({ children }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, null, children);
  return {
    __esModule: true,
    default: stub,
    Circle: stub,
    Path: stub,
    Line: stub,
  };
});

import { ServerSelector } from '../../src/components/ServerSelector';

const regions: ExitNodeRegion[] = [
  {
    countryCode: 'FI',
    countryName: 'Finland',
    city: 'Helsinki',
    latitude: 1,
    longitude: 2,
    nodeCount: 2,
    relays: [
      { id: 'fi-1', label: 'cosmic-pelican', nodeClass: 'foundation' },
      { id: 'fi-2', label: null, nodeClass: 'volunteer' },
    ],
  },
  {
    countryCode: 'FI',
    countryName: 'Finland',
    city: 'Turku',
    latitude: 3,
    longitude: 4,
    nodeCount: 1,
    relays: [{ id: 'fi-3', label: null, nodeClass: 'volunteer' }],
  },
  {
    countryCode: 'DE',
    countryName: 'Germany',
    city: 'Berlin',
    latitude: 5,
    longitude: 6,
    nodeCount: 1,
    relays: [{ id: 'de-1', label: null, nodeClass: 'volunteer' }],
  },
];

it('groups countries and routes auto, country, and exact relay selections', async () => {
  const onAuto = jest.fn();
  const onCountry = jest.fn();
  const onRelay = jest.fn();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <ServerSelector
        regions={regions}
        directoryStatus="loaded"
        selectedCountry="FI"
        selectedRelayId="fi-2"
        onAuto={onAuto}
        onCountry={onCountry}
        onRelay={onRelay}
        onRetry={jest.fn()}
      />,
    );
  });
  const press = async (label: string) =>
    ReactTestRenderer.act(async () => {
      tree.root
        .findAll(
          node =>
            node.props.accessibilityLabel === label &&
            typeof node.props.onPress === 'function',
        )[0]
        .props.onPress();
    });
  const texts = () =>
    tree.root.findAllByType(Text).map(node => node.props.children);
  expect(texts()).toContain('Helsinki, Turku • 3 relays');
  expect(texts()).not.toContain('cosmic-pelican');
  expect(
    tree.root.findAll(
      node =>
        node.props.accessibilityLabel ===
          'Finland, Helsinki, Turku • 3 relays' &&
        node.props.accessibilityState?.selected,
    ).length,
  ).toBeGreaterThan(0);
  await press('Fastest Server');
  expect(onAuto).toHaveBeenCalledTimes(1);
  await press('Germany, Berlin • 1 relay');
  expect(onCountry).toHaveBeenCalledWith('DE');
  await ReactTestRenderer.act(async () => {
    tree.root
      .findAll(
        node =>
          typeof node.props.onPress === 'function' &&
          node
            .findAllByType(Text)
            .some(text => text.props.children?.includes?.('All Countries')),
      )[0]
      .props.onPress();
  });
  await ReactTestRenderer.act(async () => {
    tree.root.findByType(TextInput).props.onChangeText('helsinki');
  });
  expect(
    tree.root
      .findByType(Modal)
      .findAllByType(Text)
      .map(node => node.props.children),
  ).not.toContain('Germany');
  // The preview remains mounted; expand the modal copy of Finland.
  const modalCountry = tree.root
    .findAll(
      node =>
        node.props.accessibilityLabel ===
          'Finland, Helsinki, Turku • 3 relays' &&
        typeof node.props.onPress === 'function',
    )
    .pop()!;
  await ReactTestRenderer.act(async () => {
    modalCountry.props.onPress();
  });
  const relay = tree.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node
        .findAllByType(Text)
        .some(text => text.props.children === 'Helsinki • Relay 2'),
  )[0];
  expect(relay.props.accessibilityState.selected).toBe(true);
  await ReactTestRenderer.act(async () => {
    relay.props.onPress();
  });
  expect(onRelay).toHaveBeenCalledWith('fi-2', 'FI');
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});
