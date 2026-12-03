import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const stub = (name: string) => {
    const Stub = ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactActual.createElement(View, props, children);
    Stub.displayName = name;
    return Stub;
  };
  const Svg = stub('Svg');
  return {
    __esModule: true,
    default: Svg,
    Svg,
    Circle: stub('SvgCircle'),
    Line: stub('SvgLine'),
    Path: stub('SvgPath'),
  };
});

import { QuickAccessList } from '../../src/components/QuickAccessList';
import type { ExitNodeRegion } from '../../src/model/exitNode';

const REGIONS: ExitNodeRegion[] = [
  {
    countryCode: 'JP',
    countryName: 'Japan',
    city: 'Tokyo',
    latitude: 35.6895,
    longitude: 139.6917,
    nodeCount: 2,
    relays: [
      { id: 'relay_jp1', label: 'proud-falcon', nodeClass: 'foundation' },
      { id: 'relay_jp2', label: null, nodeClass: 'volunteer' },
    ],
  },
];

async function render(
  element: React.ReactElement,
): Promise<ReactTestRenderer.ReactTestRenderer> {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  return tree!;
}

function findPressables(
  tree: ReactTestRenderer.ReactTestRenderer,
): ReactTestRenderer.ReactTestInstance[] {
  return tree.root.findAll(node => typeof node.props.onPress === 'function');
}

describe('QuickAccessList', () => {
  it('shows the auto row and available relays, and routes taps', async () => {
    const onAutoConnect = jest.fn();
    const onRegionPress = jest.fn();
    const tree = await render(
      <QuickAccessList
        regions={REGIONS}
        directoryStatus="loaded"
        onAutoConnect={onAutoConnect}
        onRegionPress={onRegionPress}
        onRetry={jest.fn()}
      />,
    );

    const labels = tree.root
      .findAllByType(Text)
      .map(node => node.props.children)
      .filter((child): child is string => typeof child === 'string');
    expect(labels).toEqual(
      expect.arrayContaining([
        'Quick Access',
        'Relays',
        'Auto-Select Optimal Relay',
        'Tokyo, Japan',
      ]),
    );
    // The row subtitle names the actual broker relays, not just a count.
    expect(labels.join(' ')).toContain('proud-falcon');

    const rows = findPressables(tree);
    await ReactTestRenderer.act(async () => {
      rows[0].props.onPress();
    });
    expect(onAutoConnect).toHaveBeenCalledTimes(1);

    await ReactTestRenderer.act(async () => {
      rows[1].props.onPress();
    });
    expect(onRegionPress).toHaveBeenCalledWith('JP');
    tree.unmount();
  });

  it('offers tap-to-retry when the directory failed', async () => {
    const onRetry = jest.fn();
    const tree = await render(
      <QuickAccessList
        regions={[]}
        directoryStatus="failed"
        onAutoConnect={jest.fn()}
        onRegionPress={jest.fn()}
        onRetry={onRetry}
      />,
    );
    const rows = findPressables(tree);
    // Auto row + retry row.
    await ReactTestRenderer.act(async () => {
      rows[rows.length - 1].props.onPress();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
    tree.unmount();
  });
});
