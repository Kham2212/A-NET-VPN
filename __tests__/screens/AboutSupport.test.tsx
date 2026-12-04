import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Linking, Text } from 'react-native';
import { AboutScreen } from '../../src/screens/AboutScreen';
import { refreshRemoteConfig } from '../../src/state/remoteConfig';

jest.mock('../../src/i18n', () => ({
  useStrings: () => ({
    licensesSettingTitle: 'Open-source licenses',
    licensesSettingSubtitle: 'View licenses',
  }),
}));
jest.mock('../../src/layout', () => ({
  edgePadding: () => ({}),
  layout: { column: {} },
  useTabSceneInsets: () => ({ top: 0, left: 0, bottom: 0, right: 0 }),
}));

const response = (body: unknown) =>
  ({ ok: true, json: async () => body } as Response);

async function updateConfig(body: unknown) {
  globalThis.fetch = jest.fn().mockResolvedValue(response(body));
  await ReactTestRenderer.act(async () => {
    await refreshRemoteConfig();
  });
}

test('renders default support before licenses and opens Telegram', async () => {
  await updateConfig({});
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const licenses = jest.fn();
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<AboutScreen onOpenLicenses={licenses} />);
  });
  const labels = tree.root.findAllByType(Text).map(node => node.props.children);
  expect(labels).toContain('A NET');
  expect(labels).toContain('Support A NET VPN via Telegram (@Kham_Jai)');
  expect(labels.indexOf('Buy me a coffee')).toBeLessThan(
    labels.indexOf('Open-source licenses'),
  );
  const link = tree.root.findByProps({ accessibilityLabel: 'Buy me a coffee' });
  await ReactTestRenderer.act(async () => {
    link.props.onPress();
  });
  expect(open).toHaveBeenCalledWith('https://t.me/Kham_Jai');
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
  open.mockRestore();
});

test('updates live, hides disabled, empty or unsafe URLs and retains licenses', async () => {
  await updateConfig({});
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<AboutScreen onOpenLicenses={jest.fn()} />);
  });
  const open = jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValue(new Error('unavailable'));
  await updateConfig({
    support: {
      title: 'Help us',
      subtitle: 'Thanks',
      url: 'https://example.org/support',
    },
  });
  const link = tree.root.findByProps({ accessibilityLabel: 'Help us' });
  await ReactTestRenderer.act(async () => {
    link.props.onPress();
    await Promise.resolve();
  });
  expect(open).toHaveBeenCalledWith('https://example.org/support');
  for (const support of [
    { enabled: false },
    { url: '' },
    { url: 'file:///data/private' },
  ]) {
    await updateConfig({ support });
    expect(
      tree.root.findAllByProps({ accessibilityRole: 'link' }),
    ).toHaveLength(0);
    expect(
      tree.root.findAllByType(Text).map(node => node.props.children),
    ).toContain('Open-source licenses');
  }
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
  open.mockRestore();
});
