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

test('parses a custom interstitial placement with the documented default', () => {
  expect(parseRemoteConfig({}).ads.interstitialPlacementId).toBe(
    'BP_Interstitial_Android',
  );
  expect(
    parseRemoteConfig({ ads: { interstitialPlacementId: '  inter-custom  ' } })
      .ads.interstitialPlacementId,
  ).toBe('inter-custom');
});

test.each(['completed', 'skipped'] as const)(
  'after rewarded no-fill an interstitial %s earns credit immediately',
  async result => {
    const bridge = {
      loadRewardedAd: jest.fn(
        async placement => placement === defaultAds.interstitialPlacementId,
      ),
      initialize: jest.fn(),
      showRewardedResult: jest.fn().mockResolvedValue(result),
      setSessionDeadline: jest.fn(),
    };
    const countdown = jest.fn();
    const placements = jest.fn();
    await expect(
      requestRewarded(
        defaultAds,
        countdown,
        () => true,
        bridge,
        undefined,
        placements,
      ),
    ).resolves.toBe('completed');
    expect(bridge.loadRewardedAd.mock.calls).toEqual([
      [defaultAds.rewardedPlacementId],
      [defaultAds.interstitialPlacementId],
    ]);
    expect(bridge.showRewardedResult).toHaveBeenCalledWith(
      defaultAds.interstitialPlacementId,
    );
    expect(placements.mock.calls).toEqual([
      [defaultAds.rewardedPlacementId],
      [defaultAds.interstitialPlacementId],
    ]);
    expect(countdown).toHaveBeenLastCalledWith(null);
  },
);

test('neither no-fill placement grants fallback before the full twenty seconds', async () => {
  jest.useFakeTimers();
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(false),
    initialize: jest.fn(),
    showRewardedResult: jest.fn(),
    setSessionDeadline: jest.fn(),
  };
  const done = jest.fn();
  const result = requestRewarded(
    defaultAds,
    jest.fn(),
    () => true,
    bridge,
  ).then(done);
  await jest.advanceTimersByTimeAsync(19_999);
  expect(done).not.toHaveBeenCalled();
  expect(bridge.loadRewardedAd).toHaveBeenCalledWith(
    defaultAds.rewardedPlacementId,
  );
  expect(bridge.loadRewardedAd).toHaveBeenCalledWith(
    defaultAds.interstitialPlacementId,
  );
  await jest.advanceTimersByTimeAsync(1);
  await result;
  expect(done).toHaveBeenCalledWith('fallback');
  expect(bridge.showRewardedResult).not.toHaveBeenCalled();
});

test('a failed rewarded show attempts interstitial and a rewarded skip never does', async () => {
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest
      .fn()
      .mockResolvedValueOnce('unavailable')
      .mockResolvedValueOnce('skipped'),
    setSessionDeadline: jest.fn(),
  };
  await expect(
    requestRewarded(defaultAds, jest.fn(), () => true, bridge),
  ).resolves.toBe('completed');
  expect(bridge.showRewardedResult.mock.calls).toEqual([
    [defaultAds.rewardedPlacementId],
    [defaultAds.interstitialPlacementId],
  ]);
  bridge.showRewardedResult.mockReset().mockResolvedValue('skipped');
  await expect(
    requestRewarded(defaultAds, jest.fn(), () => true, bridge),
  ).resolves.toBe('skipped');
  expect(bridge.showRewardedResult).toHaveBeenCalledTimes(1);
});

test('identical placement IDs do not turn a rewarded skip into credit', async () => {
  const bridge = {
    loadRewardedAd: jest.fn().mockResolvedValue(true),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('skipped'),
    setSessionDeadline: jest.fn(),
  };
  const ads = {
    ...defaultAds,
    interstitialPlacementId: defaultAds.rewardedPlacementId,
  };
  await expect(
    requestRewarded(ads, jest.fn(), () => true, bridge),
  ).resolves.toBe('skipped');
});

test('a stalled rewarded load switches to interstitial within the same window', async () => {
  jest.useFakeTimers();
  const bridge = {
    loadRewardedAd: jest.fn((placement: string) =>
      placement === defaultAds.rewardedPlacementId
        ? new Promise<boolean>(() => {})
        : Promise.resolve(true),
    ),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('skipped'),
    setSessionDeadline: jest.fn(),
  };
  const result = requestRewarded(defaultAds, jest.fn(), () => true, bridge);
  await jest.advanceTimersByTimeAsync(2500);
  await expect(result).resolves.toBe('completed');
  expect(bridge.showRewardedResult).toHaveBeenCalledWith(
    defaultAds.interstitialPlacementId,
  );
});

test('two completed interstitial views grant the configured multi-ad duration', async () => {
  const bridge = {
    loadRewardedAd: jest.fn(
      async (placement: string) =>
        placement === defaultAds.interstitialPlacementId,
    ),
    initialize: jest.fn(),
    showRewardedResult: jest.fn().mockResolvedValue('skipped'),
    setSessionDeadline: jest.fn(),
  };
  await expect(
    earnMinutes(defaultAds, 2, () =>
      requestRewarded(defaultAds, jest.fn(), () => true, bridge),
    ),
  ).resolves.toBe(360);
  expect(bridge.showRewardedResult).toHaveBeenCalledTimes(2);
});
