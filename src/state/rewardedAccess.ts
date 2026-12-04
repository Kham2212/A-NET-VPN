import { NativeModules, Platform } from 'react-native';
import type { AdsConfig } from './remoteConfig';

type AdResult = 'completed' | 'skipped' | 'unavailable';
interface UnityBridge {
  initialize(gameId: string, testMode: boolean): Promise<boolean>;
  loadRewardedAd(placement: string): Promise<boolean>;
  showRewardedResult(placement: string): Promise<AdResult>;
  setSessionDeadline(expiresAt: number): Promise<void>;
}

export const unityAds: UnityBridge | undefined =
  Platform.OS === 'android' ? NativeModules.UnityAdsModule : undefined;
const delay = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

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
  announce = false,
): Promise<AdResult | 'fallback'> {
  const deadline = Date.now() + 20_000;
  while (active() && Date.now() < deadline) {
    const attempt = Date.now();
    // The first call also checks the native preload cache.
    const loading = Promise.resolve().then(
      () => bridge?.loadRewardedAd(ads.rewardedPlacementId) ?? false,
    );
    const indicator = setTimeout(() => {
      if (active()) onRequest(deadline);
    }, 120);
    const loaded = await loadWithin(
      loading,
      Math.min(2500, deadline - attempt),
    );
    clearTimeout(indicator);
    if (!active()) {
      return 'unavailable';
    }
    if (loaded && bridge && Date.now() < deadline) {
      if (announce) {
        onRequest(deadline);
        await delay(400);
        if (!active()) {
          return 'unavailable';
        }
      }
      onRequest(null);
      const result = await bridge
        .showRewardedResult(ads.rewardedPlacementId)
        .catch(() => 'unavailable' as const);
      if (result !== 'unavailable') {
        return result;
      }
    }
    onRequest(deadline);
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
