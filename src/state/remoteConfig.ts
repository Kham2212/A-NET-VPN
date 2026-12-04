/** Optional, fail-open configuration for the in-app notice and maintenance screen. */
import { useSyncExternalStore } from 'react';

export const REMOTE_CONFIG_URL =
  'https://raw.githubusercontent.com/gam81557-ui/Coffee-Net/main/Maintenance.json';
const TIMEOUT_MS = 5000;

export interface RemoteMessage {
  title: string;
  message: string;
}
export interface RemoteNotice extends RemoteMessage {
  buttonText: string;
  actionUrl: string;
}
export const defaultAds = {
  enabled: false,
  unityGameId: '800487776',
  rewardedPlacementId: 'BP_Rewarded_Android',
  interstitialPlacementId: 'BP_Interstitial_Android',
  bannerPlacementId: 'BP_Banner_Android',
  testMode: false,
  sessionMinutesPerAd: 180,
  multiAdCount: 2,
  multiAdMinutes: 360,
};
export type AdsConfig = typeof defaultAds;

export const defaultSupport = {
  enabled: true,
  title: 'Buy me a coffee',
  subtitle: 'Support A NET VPN via Telegram (@Kham_Jai)',
  url: 'https://t.me/Kham_Jai',
};
export type SupportConfig = typeof defaultSupport;

export interface RemoteConfig {
  ads: AdsConfig;
  support: SupportConfig;
  maintenance: RemoteMessage | null;
  notice: RemoteNotice | null;
}
interface RemoteState extends RemoteConfig {
  loading: boolean;
}

const emptyConfig: RemoteConfig = {
  maintenance: null,
  notice: null,
  ads: defaultAds,
  support: defaultSupport,
};
let state: RemoteState = { ...emptyConfig, loading: false };
let initialized = false;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function record(value: unknown): Record<string, unknown> | null {
  return value != null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function parseRemoteConfig(value: unknown): RemoteConfig {
  const root = record(value);
  if (!root) {
    throw new Error('Invalid remote configuration');
  }
  const maintenance = record(root.maintenance);
  const notice = record(root.notice);
  const noticeActionUrl = text(notice?.actionUrl);
  const maintenanceEnabled =
    root.maintenance === true ||
    root.isMaintenance === true ||
    maintenance?.enabled === true;
  const noticeEnabled = root.showNotice === true || notice?.enabled === true;
  const ads = record(root.ads);
  const support = record(root.support);
  const positive = (candidate: unknown, fallback: number, max: number) =>
    typeof candidate === 'number' &&
    Number.isSafeInteger(candidate) &&
    candidate > 0 &&
    candidate <= max
      ? candidate
      : fallback;
  return {
    support: {
      enabled:
        typeof support?.enabled === 'boolean'
          ? support.enabled
          : defaultSupport.enabled,
      title: text(support?.title, defaultSupport.title),
      subtitle: text(support?.subtitle, defaultSupport.subtitle),
      url:
        typeof support?.url === 'string'
          ? support.url.trim()
          : defaultSupport.url,
    },
    ads: {
      enabled: ads?.enabled === true,
      unityGameId: text(ads?.unityGameId, defaultAds.unityGameId),
      rewardedPlacementId: text(
        ads?.rewardedPlacementId,
        defaultAds.rewardedPlacementId,
      ),
      interstitialPlacementId: text(
        ads?.interstitialPlacementId,
        defaultAds.interstitialPlacementId,
      ),
      bannerPlacementId:
        typeof ads?.bannerPlacementId === 'string'
          ? ads.bannerPlacementId.trim()
          : defaultAds.bannerPlacementId,
      testMode: ads?.testMode === true,
      sessionMinutesPerAd: positive(
        ads?.sessionMinutesPerAd,
        defaultAds.sessionMinutesPerAd,
        1440,
      ),
      multiAdCount: positive(ads?.multiAdCount, defaultAds.multiAdCount, 10),
      multiAdMinutes: positive(
        ads?.multiAdMinutes,
        defaultAds.multiAdMinutes,
        1440,
      ),
    },
    maintenance: maintenanceEnabled
      ? {
          title: text(maintenance?.title, 'System Maintenance'),
          message: text(maintenance?.message, text(root.message)),
        }
      : null,
    notice: noticeEnabled
      ? {
          title: text(notice?.title, 'Notice'),
          message: text(notice?.message),
          buttonText: text(
            notice?.buttonText,
            noticeActionUrl ? 'Join Channel' : 'OK',
          ),
          actionUrl: noticeActionUrl,
        }
      : null,
  };
}

function publish(next: RemoteState): void {
  state = next;
  listeners.forEach(listener => listener());
}

async function fetchConfig(): Promise<RemoteConfig> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(REMOTE_CONFIG_URL, {
          signal: controller.signal,
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!response.ok) {
          throw new Error('Remote configuration unavailable');
        }
        return parseRemoteConfig(await response.json());
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error('Remote configuration timed out'));
        }, TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/** One initial request per app process; retry is explicit and coalesces concurrent calls. */
export function refreshRemoteConfig(): Promise<void> {
  if (pending) {
    return pending;
  }
  initialized = true;
  publish({ ...state, loading: true });
  pending = fetchConfig()
    .then(config => {
      publish({ ...config, loading: false });
    })
    .catch(() => {
      // An initial failure leaves the app usable. A failed retry retains a known maintenance gate.
      publish({ ...state, loading: false });
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function initializeRemoteConfig(): Promise<void> {
  return initialized ? pending ?? Promise.resolve() : refreshRemoteConfig();
}

export async function remoteConnectionAllowed(): Promise<boolean> {
  await initializeRemoteConfig();
  return state.maintenance == null;
}

export function dismissRemoteNotice(): void {
  publish({ ...state, notice: null });
}

export function getRemoteConfig(): RemoteConfig {
  return state;
}

export function useRemoteConfig(): RemoteState {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state,
  );
}
