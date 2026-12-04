import { defaultAds, parseRemoteConfig } from '../../src/state/remoteConfig';
import {
  createSessionWriter,
  earnMinutes,
  requestRewarded,
} from '../../src/state/rewardedAccess';

afterEach(() => jest.useRealTimers());

test('defaults to disabled and supports an intentionally disabled banner', () => {
  expect(parseRemoteConfig({}).ads).toEqual(defaultAds);
  expect(
    parseRemoteConfig({
      ads: { enabled: true, bannerPlacementId: '', multiAdCount: -2 },
    }).ads,
  ).toEqual({ ...defaultAds, enabled: true, bannerPlacementId: '' });
});

test('retries a stalled load for twenty seconds before granting fallback', async () => {
  jest.useFakeTimers();
  const loadRewardedAd = jest.fn(() => new Promise<boolean>(() => {}));
  const bridge = {
    loadRewardedAd,
    initialize: jest.fn(),
    showRewardedResult: jest.fn(),
    setSessionDeadline: jest.fn(),
  };
  const finished = jest.fn();
  const timer = jest.fn();
  const request = requestRewarded(defaultAds, timer, () => true, bridge).then(
    finished,
  );
  await jest.advanceTimersByTimeAsync(19_999);
  expect(finished).not.toHaveBeenCalled();
  expect(timer).toHaveBeenCalledWith(expect.any(Number));
  expect(loadRewardedAd).toHaveBeenCalledTimes(8);
  await jest.advanceTimersByTimeAsync(1);
  await request;
  expect(finished).toHaveBeenCalledWith('fallback');
  expect(bridge.showRewardedResult).not.toHaveBeenCalled();
});

test('shows a loaded ad immediately and preserves the skip result', async () => {
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('skipped'),
    setSessionDeadline: jest.fn(),
  };
  await expect(
    requestRewarded(defaultAds, jest.fn(), () => true, bridge),
  ).resolves.toBe('skipped');
  expect(bridge.showRewardedResult).toHaveBeenCalledTimes(1);
});

test('grants partial credit on second-ad skip and full access on no-fill', async () => {
  await expect(
    earnMinutes(defaultAds, 2, async i => (i === 1 ? 'completed' : 'skipped')),
  ).resolves.toBe(180);
  await expect(
    earnMinutes(defaultAds, 2, async () => 'fallback'),
  ).resolves.toBe(360);
  await expect(earnMinutes(defaultAds, 1, async () => 'skipped')).resolves.toBe(
    0,
  );
});

test('hides the countdown and shows an ad as soon as a pending native load completes', async () => {
  jest.useFakeTimers();
  let complete!: (value: boolean) => void;
  const load = new Promise<boolean>(resolve => {
    complete = resolve;
  });
  const bridge = {
    loadRewardedAd: jest.fn().mockReturnValue(load),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('completed'),
    setSessionDeadline: jest.fn(),
  };
  const countdown = jest.fn();
  const result = requestRewarded(defaultAds, countdown, () => true, bridge);
  await jest.advanceTimersByTimeAsync(200);
  expect(countdown).toHaveBeenCalledWith(expect.any(Number));
  complete(true);
  await expect(result).resolves.toBe('completed');
  expect(countdown).toHaveBeenLastCalledWith(null);
  expect(countdown.mock.invocationCallOrder.at(-1)).toBeLessThan(
    bridge.showRewardedResult.mock.invocationCallOrder[0],
  );
});

test('missing Android bridge still follows the timeout fallback', async () => {
  jest.useFakeTimers();
  const countdown = jest.fn();
  const result = requestRewarded(defaultAds, countdown, () => true);
  await jest.advanceTimersByTimeAsync(20_000);
  await expect(result).resolves.toBe('fallback');
});

test('a failed initialization cannot load an ad with a previous SDK identity', async () => {
  jest.useFakeTimers();
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('completed'),
    setSessionDeadline: jest.fn(),
  };
  const result = requestRewarded(
    defaultAds,
    jest.fn(),
    () => true,
    bridge,
    Promise.resolve(false),
  );
  await jest.advanceTimersByTimeAsync(20_000);
  await expect(result).resolves.toBe('fallback');
  expect(bridge.loadRewardedAd).not.toHaveBeenCalled();
  expect(bridge.showRewardedResult).not.toHaveBeenCalled();
});

test('waits for initialization before loading and showing a rewarded ad', async () => {
  let initialized!: (ok: boolean) => void;
  const initialization = new Promise<boolean>(resolve => {
    initialized = resolve;
  });
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('completed'),
    setSessionDeadline: jest.fn(),
  };
  const result = requestRewarded(
    defaultAds,
    jest.fn(),
    () => true,
    bridge,
    initialization,
  );
  await Promise.resolve();
  expect(bridge.loadRewardedAd).not.toHaveBeenCalled();
  initialized(true);
  await expect(result).resolves.toBe('completed');
  expect(bridge.loadRewardedAd).toHaveBeenCalledTimes(1);
});

test('does not start a native load after the request has timed out', async () => {
  jest.useFakeTimers();
  let finishInit!: (ok: boolean) => void;
  const initialization = new Promise<boolean>(resolve => {
    finishInit = resolve;
  });
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('completed'),
    setSessionDeadline: jest.fn(),
  };
  const result = requestRewarded(
    defaultAds,
    jest.fn(),
    () => true,
    bridge,
    initialization,
  );
  await jest.advanceTimersByTimeAsync(20_000);
  await expect(result).resolves.toBe('fallback');
  finishInit(true);
  await Promise.resolve();
  await Promise.resolve();
  expect(bridge.loadRewardedAd).not.toHaveBeenCalled();
});

test('session expiry writes remain ordered and recover after a storage error', async () => {
  let finishFirst!: () => void;
  const firstWrite = new Promise<void>(resolve => {
    finishFirst = resolve;
  });
  const write = jest
    .fn<Promise<void>, [number]>()
    .mockReturnValueOnce(firstWrite)
    .mockRejectedValueOnce(new Error('disk failure'))
    .mockResolvedValue(undefined);
  const save = createSessionWriter(write);
  const first = save(100);
  const second = save(200);
  const third = save(300);
  await Promise.resolve();
  expect(write.mock.calls).toEqual([[100]]);
  finishFirst();
  await Promise.all([first, second, third]);
  expect(write.mock.calls).toEqual([[100], [200], [300]]);
});
