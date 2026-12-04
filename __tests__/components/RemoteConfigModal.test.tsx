import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Linking, Modal } from 'react-native';

jest.mock('../../src/state/remoteConfig', () => ({
  useRemoteConfig: jest.fn(),
  dismissRemoteNotice: jest.fn(),
  refreshRemoteConfig: jest.fn(),
}));
jest.mock('../../src/i18n', () => ({
  useStrings: () => ({ serverClose: 'Close', remoteRetry: 'Retry' }),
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
    Line: stub,
    Path: stub,
  };
});
import { RemoteConfigModal } from '../../src/components/RemoteConfigModal';
import {
  dismissRemoteNotice,
  refreshRemoteConfig,
  useRemoteConfig,
} from '../../src/state/remoteConfig';

const state = useRemoteConfig as jest.Mock;
async function render() {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<RemoteConfigModal />);
  });
  return tree;
}
function button(tree: ReactTestRenderer.ReactTestRenderer, label: string) {
  return tree.root.findAll(
    node =>
      typeof node.props.onPress === 'function' &&
      node.findAll(node2 => node2.props.children === label).length > 0,
  )[0];
}

afterEach(() => jest.clearAllMocks());

test('maintenance takes priority, cannot be dismissed by back, and retries', async () => {
  state.mockReturnValue({
    maintenance: { title: 'Maintenance', message: 'Wait' },
    notice: {
      title: 'News',
      message: 'Hello',
      actionUrl: '',
      buttonText: 'OK',
    },
    loading: false,
  });
  const tree = await render();
  expect(tree.root.findAllByProps({ children: 'News' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ children: 'Close' })).toHaveLength(0);
  tree.root.findByType(Modal).props.onRequestClose();
  expect(dismissRemoteNotice).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {
    button(tree, 'Retry').props.onPress();
  });
  expect(refreshRemoteConfig).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});

test('notice button dismisses without URL and opens the supplied URL when present', async () => {
  const notice = {
    title: 'News',
    message: 'Hello',
    actionUrl: '',
    buttonText: 'OK',
  };
  state.mockReturnValue({ maintenance: null, notice, loading: false });
  const tree = await render();
  expect(tree.root.findAllByProps({ children: 'Close' })).toHaveLength(0);
  await ReactTestRenderer.act(async () => {
    button(tree, 'OK').props.onPress();
  });
  expect(dismissRemoteNotice).toHaveBeenCalledTimes(1);
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  state.mockReturnValue({
    maintenance: null,
    notice: { ...notice, actionUrl: 'https://example.org' },
    loading: false,
  });
  await ReactTestRenderer.act(async () => {
    tree.update(<RemoteConfigModal />);
  });
  await ReactTestRenderer.act(async () => {
    button(tree, 'OK').props.onPress();
  });
  expect(openURL).toHaveBeenCalledWith('https://example.org');
  expect(dismissRemoteNotice).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
  openURL.mockRestore();
});

test('link notice provides separate configurable action and Close buttons', async () => {
  state.mockReturnValue({
    maintenance: null,
    notice: {
      title: 'Welcome',
      message: 'Join us',
      actionUrl: 'https://t.me/example',
      buttonText: 'Join Channel',
    },
    loading: false,
  });
  const openURL = jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValue(new Error('no handler'));
  const tree = await render();
  expect(button(tree, 'Join Channel')).toBeDefined();
  expect(button(tree, 'Close')).toBeDefined();
  await ReactTestRenderer.act(async () => {
    button(tree, 'Join Channel').props.onPress();
    await Promise.resolve();
  });
  expect(openURL).toHaveBeenCalledWith('https://t.me/example');
  expect(dismissRemoteNotice).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {
    button(tree, 'Close').props.onPress();
  });
  expect(dismissRemoteNotice).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
  openURL.mockRestore();
});
