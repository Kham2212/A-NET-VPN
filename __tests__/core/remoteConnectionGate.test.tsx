import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../../src/state/remoteConfig', () => ({
  remoteConnectionAllowed: jest.fn(),
}));
jest.mock('../../src/state/store', () => ({
  applyNativeState: jest.fn(),
  flushSplitTunnelPush: jest.fn(async () => {}),
  getAppState: () => ({ native: { status: 'disconnected' } }),
  useAppState: jest.fn(),
}));
jest.mock('../../src/native/OpenRungVpn', () => ({
  OpenRungVpn: {
    prepare: jest.fn(async () => true),
    connect: jest.fn(async () => {}),
    getState: jest.fn(async () => ({})),
    disconnect: jest.fn(),
  },
  subscribeConnectRequests: jest.fn(),
  subscribeVpnState: jest.fn(),
}));

import {
  OpenRungVpn,
  subscribeConnectRequests,
} from '../../src/native/OpenRungVpn';
import { remoteConnectionAllowed } from '../../src/state/remoteConfig';
import { useVpnActions } from '../../src/state/useVpnState';

it('blocks app and widget requests and rechecks before dispatch after consent', async () => {
  const allowed = remoteConnectionAllowed as jest.MockedFunction<
    typeof remoteConnectionAllowed
  >;
  let actions!: ReturnType<typeof useVpnActions>;
  function Consumer() {
    actions = useVpnActions();
    return null;
  }
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<Consumer />);
  });
  allowed.mockResolvedValue(false);
  await actions.prepareAndConnect('FI');
  expect(OpenRungVpn.prepare).not.toHaveBeenCalled();
  expect(OpenRungVpn.connect).not.toHaveBeenCalled();
  const widgetRequest = (subscribeConnectRequests as jest.Mock).mock
    .calls[0][0];
  await ReactTestRenderer.act(async () => {
    widgetRequest();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(OpenRungVpn.prepare).not.toHaveBeenCalled();
  allowed.mockResolvedValueOnce(true).mockResolvedValue(false);
  await actions.prepareAndConnect('FI');
  expect(OpenRungVpn.prepare).toHaveBeenCalledTimes(1);
  expect(OpenRungVpn.connect).not.toHaveBeenCalled();
  allowed.mockResolvedValue(true);
  await actions.prepareAndConnect('FI', 'relay-1');
  expect(OpenRungVpn.connect).toHaveBeenCalledWith(expect.any(String), 'FI', 'relay-1');
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});
