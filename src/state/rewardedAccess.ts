import { NativeModules, Platform } from 'react-native';
import type { AdsConfig } from './remoteConfig';

type AdResult = 'completed' | 'skipped' | 'unavailable';
interface UnityBridge {
  initialize(gameId: string, testMode: boolean): Promise<boolean>;
  loadRewardedAd(placement: string): Promise<boolean>;
  getRewardedStatus?(placement: string): Promise<string>;
  showRewardedResult(placement: string): Promise<AdResult>;
  setSessionDeadline(expiresAt: number): Promise<void>;
}

export const unityAds: UnityBridge | undefined =
  Platform.OS === 'android' ? NativeModules.UnityAdsModule : undefined;
const delay = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

/** Preserve the latest entitlement when asynchronous storage writes finish out of order. */
export function createSessionWriter(write: (value: number) => Promise<void>) {
  let pending = Promise.resolve();
  return (value: number): Promise<void> => {
    pending = pending.then(() => write(value)).catch(() => {});
    return pending;
  };
}

/** Bound a potentially stalled native load without leaving a timeout pending after success. */
async function loadWithin(
  load: Promise<boolean>,
  ms: number,
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      load.catch(() => false),
      new Promise<boolean>(resolve => {
        timer = setTimeout(() => resolve(false), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function requestRewarded(
  ads: AdsConfig,
  onRequest: (deadline: number | null) => void,
  active: () => boolean,
  bridge = unityAds,
  initialization?: Promise<boolean>,
  onPlacement?: (placement: string) => void,
): Promise<AdResult | 'fallback'> {
  const deadline = Date.now() + 20_000;
  const placements = [ads.rewardedPlacementId];
  if (ads.interstitialPlacementId !== ads.rewardedPlacementId) {
    placements.push(ads.interstitialPlacementId);
  }
  while (active() && Date.now() < deadline) {
    const attempt = Date.now();
    for (const placement of placements) {
      if (!active() || Date.now() >= deadline) break;
      onPlacement?.(placement);
      // Each placement is allowed to use its own preloaded native cache.
      const loading = Promise.resolve().then(async () => {
        if (initialization && !(await initialization)) return false;
        if (!active() || Date.now() >= deadline) return false;
        return bridge?.loadRewardedAd(placement) ?? false;
      });
      const indicator = setTimeout(() => {
        if (active()) onRequest(deadline);
      }, 120);
      const loaded = await loadWithin(
        loading,
        Math.min(2500, deadline - Date.now()),
      );
      clearTimeout(indicator);
      if (!active()) {
        return 'unavailable';
      }
      if (loaded && bridge && Date.now() < deadline) {
        onRequest(null);
        const result = await bridge
          .showRewardedResult(placement)
          .catch(() => 'unavailable' as const);
        if (result !== 'unavailable') {
          return placement !== ads.rewardedPlacementId ? 'completed' : result;
        }
      }
      onRequest(deadline);
    }
    const wait = Math.min(deadline - Date.now(), 2500 - (Date.now() - attempt));
    if (wait > 0) {
      await delay(wait);
    }
  }
  onRequest(null);
  return active() ? 'fallback' : 'unavailable';
}

export async function earnMinutes(
  ads: AdsConfig,
  count: number,
  request: (index: number) => Promise<AdResult | 'fallback'>,
): Promise<number> {
  let earned = 0;
  for (let index = 1; index <= count; index++) {
    const result = await request(index);
    if (result === 'fallback') {
      return count === 1 ? ads.sessionMinutesPerAd : ads.multiAdMinutes;
    }
    if (result !== 'completed') {
      return earned;
    }
    earned += ads.sessionMinutesPerAd;
  }
  return count === 1 ? ads.sessionMinutesPerAd : ads.multiAdMinutes;
}
