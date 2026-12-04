import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const mock = Object.create(actual);
  Object.defineProperty(mock, 'Platform', {
    value: { ...actual.Platform, OS: 'android' },
  });
  Object.defineProperty(mock, 'NativeModules', {
    value: {
      UnityAdsModule: {
        initialize: jest.fn(),
        loadRewardedAd: jest.fn(),
        showRewardedResult: jest.fn(),
        getRewardedStatus: jest.fn(),
        setSessionDeadline: jest.fn(),
      },
    },
  });
  return mock;
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
  },
}));
jest.mock('../../src/state/remoteConfig', () => {
  const actual = jest.requireActual('../../src/state/remoteConfig');
  return {
    ...actual,
    useRemoteConfig: jest.fn(),
    getRemoteConfig: jest.fn(),
    remoteConnectionAllowed: jest.fn(async () => true),
  };
});

import {
  defaultAds,
  defaultSupport,
  getRemoteConfig,
  useRemoteConfig,
} from '../../src/state/remoteConfig';
import { useRewardedAccess } from '../../src/state/useRewardedAccess';

const mockBridge = require('react-native').NativeModules.UnityAdsModule;

test('preloads both placements and connects after a skipped interstitial', async () => {
  const ads = { ...defaultAds, enabled: true };
  const config = {
    ads,
    maintenance: null,
    notice: null,
    support: defaultSupport,
    loading: false,
  };
  (getRemoteConfig as jest.Mock).mockReturnValue(config);
  (useRemoteConfig as jest.Mock).mockReturnValue(config);
  mockBridge.initialize.mockResolvedValue(true);
  mockBridge.loadRewardedAd.mockResolvedValue(false);
  mockBridge.showRewardedResult.mockResolvedValue('skipped');
  mockBridge.setSessionDeadline.mockResolvedValue(undefined);
  const connect = jest.fn(async () => {});
  const disconnect = jest.fn(async () => {});
  let access!: ReturnType<typeof useRewardedAccess>;
  function Consumer() {
    access = useRewardedAccess(connect, false, disconnect);
    return null;
  }
  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<Consumer />);
    await Promise.resolve();
  });
  expect(require('react-native').Platform.OS).toBe('android');
  expect(require('../../src/state/rewardedAccess').unityAds).toBe(mockBridge);
  expect(mockBridge.initialize).toHaveBeenCalled();
  expect(mockBridge.loadRewardedAd).toHaveBeenCalledWith(
    ads.rewardedPlacementId,
  );
  expect(mockBridge.loadRewardedAd).toHaveBeenCalledWith(
    ads.interstitialPlacementId,
  );
  mockBridge.loadRewardedAd.mockImplementation(
    async (placement: string) => placement === ads.interstitialPlacementId,
  );
  await ReactTestRenderer.act(async () => {
    await access.requestConnect('FI', 'relay-1');
  });
  await ReactTestRenderer.act(async () => {
    await access.earn(1);
  });
  expect(mockBridge.showRewardedResult).toHaveBeenCalledWith(
    ads.interstitialPlacementId,
  );
  expect(connect).toHaveBeenCalledWith('FI', 'relay-1');
  expect(mockBridge.setSessionDeadline).toHaveBeenCalledWith(
    expect.any(Number),
  );
  expect(access.remaining).toBeGreaterThan(0);
  await ReactTestRenderer.act(async () => {
    tree.unmount();
  });
});
