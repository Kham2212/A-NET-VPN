import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getRemoteConfig,
  remoteConnectionAllowed,
  useRemoteConfig,
} from './remoteConfig';
import {
  createSessionWriter,
  earnMinutes,
  requestRewarded,
  unityAds,
} from './rewardedAccess';

const storageKey = 'anet.vpn-access-expires';
const saveDeadline = createSessionWriter(value =>
  AsyncStorage.setItem(storageKey, String(value)),
);
type Target = { country: string | null; relayId?: string };
type Connect = (country: string | null, relayId?: string) => Promise<void>;

let deadline = 0;
let hydration: Promise<void> | undefined;
function hydrate() {
  return (hydration ??= Promise.resolve()
    .then(async () => {
      const value = Number(await AsyncStorage.getItem(storageKey));
      if (Number.isSafeInteger(value) && value > 0) {
        deadline = value;
      }
    })
    .catch(() => {}));
}

export function useRewardedAccess(
  connect: Connect,
  isConnected: boolean,
  disconnect: () => Promise<void>,
) {
  const { ads, maintenance } = useRemoteConfig();
  const {
    enabled,
    unityGameId,
    testMode,
    rewardedPlacementId,
    interstitialPlacementId,
  } = ads;
  const [adStatus, setAdStatus] = useState('');
  const [statusPlacement, setStatusPlacement] = useState(rewardedPlacementId);
  const [readyKey, setReadyKey] = useState('');
  const [expiresAt, setExpiresAt] = useState(deadline);
  const [now, setNow] = useState(Date.now);
  const [target, setTarget] = useState<Target | null>(null);
  const targetRef = useRef<Target | null>(null);
  const [progress, setProgress] = useState<{
    index: number;
    count: number;
    deadline: number | null;
  } | null>(null);
  const running = useRef(false);
  const cancelled = useRef(false);
  const mounted = useRef(true);
  const expirySent = useRef(0);
  const adsEnabled = enabled && Platform.OS === 'android';
  const key = JSON.stringify([unityGameId, testMode]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!adsEnabled || !unityAds) {
      return;
    }
    const bridge = unityAds;
    let active = true;
    bridge
      .initialize(unityGameId, testMode)
      .then(ok => {
        if (ok && active) {
          setReadyKey(key);
          bridge.loadRewardedAd(rewardedPlacementId).catch(() => {});
          if (interstitialPlacementId !== rewardedPlacementId) {
            bridge.loadRewardedAd(interstitialPlacementId).catch(() => {});
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    adsEnabled,
    unityGameId,
    testMode,
    key,
    rewardedPlacementId,
    interstitialPlacementId,
  ]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    let active = true;
    hydrate().then(() => {
      if (!active) {
        return;
      }
      setExpiresAt(deadline);
      unityAds?.setSessionDeadline(adsEnabled ? deadline : 0).catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [adsEnabled]);

  useEffect(() => {
    if (!adsEnabled || (!isConnected && progress == null)) {
      return;
    }
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (
        isConnected &&
        deadline > 0 &&
        time >= deadline &&
        expirySent.current !== deadline
      ) {
        expirySent.current = deadline;
        disconnect().catch(() => {
          expirySent.current = 0;
        });
      }
    };
    tick();
    const timer = setInterval(tick, progress == null ? 1000 : 250);
    const app = AppState.addEventListener('change', tick);
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [adsEnabled, isConnected, progress, disconnect]);

  const requesting = progress?.deadline != null;
  useEffect(() => {
    if (!requesting) return;
    const getStatus = unityAds?.getRewardedStatus;
    if (!getStatus) {
      setAdStatus(unityAds ? 'STATUS_UNAVAILABLE' : 'MODULE_NULL');
      return;
    }
    let active = true;
    let pending = false;
    const update = async () => {
      if (pending) return;
      pending = true;
      try {
        const status = await unityAds?.getRewardedStatus?.(statusPlacement);
        if (active) setAdStatus(status ?? 'STATUS_UNAVAILABLE');
      } catch {
        if (active) setAdStatus('STATUS_UNAVAILABLE');
      } finally {
        pending = false;
      }
    };
    update();
    const timer = setInterval(update, 250);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [requesting, statusPlacement]);

  const requestConnect = useCallback<Connect>(
    async (country, relayId) => {
      if (Platform.OS !== 'android') {
        await connect(country, relayId);
        return;
      }
      if (!(await remoteConnectionAllowed())) {
        return;
      }
      if (!getRemoteConfig().ads.enabled) {
        await connect(country, relayId);
        return;
      }
      await hydrate();
      if (running.current || targetRef.current != null) {
        return;
      }
      if (deadline > Date.now()) {
        await unityAds?.setSessionDeadline(deadline).catch(() => {});
        await connect(country, relayId);
      } else {
        targetRef.current = { country, relayId };
        setTarget(targetRef.current);
      }
    },
    [connect],
  );

  const close = () => {
    if (running.current) {
      cancelled.current = true;
    } else {
      targetRef.current = null;
      setTarget(null);
    }
  };

  const earn = async (count: number, extension = false) => {
    const bridge = unityAds;
    if (running.current || (!extension && targetRef.current == null)) {
      return;
    }
    const selected = extension ? null : targetRef.current;
    running.current = true;
    cancelled.current = false;
    const mayUseAds = () =>
      mounted.current &&
      getRemoteConfig().ads.enabled &&
      !getRemoteConfig().maintenance;
    const active = () => {
      const current = getRemoteConfig().ads;
      return (
        mayUseAds() &&
        !cancelled.current &&
        current.unityGameId === unityGameId &&
        current.testMode === testMode &&
        current.rewardedPlacementId === rewardedPlacementId &&
        current.interstitialPlacementId === interstitialPlacementId
      );
    };
    let initializedSuccessfully = false;
    try {
      // The preload normally initialized Unity already. Retry initialization if it failed.
      const initialization = bridge
        ?.initialize(unityGameId, testMode)
        .then(ok => {
          initializedSuccessfully = ok;
          if (ok && mayUseAds()) setReadyKey(key);
          return ok;
        })
        .catch(() => false);
      const minutes = await earnMinutes(ads, count, index => {
        if (!active()) {
          return Promise.resolve('unavailable');
        }
        setAdStatus(bridge ? '' : 'MODULE_NULL');
        setStatusPlacement(rewardedPlacementId);
        setProgress({ index, count, deadline: null });
        return requestRewarded(
          ads,
          value => {
            if (mounted.current) {
              setProgress({ index, count, deadline: value });
            }
          },
          active,
          bridge,
          initialization,
          placement => {
            if (mounted.current) setStatusPlacement(placement);
          },
        );
      });
      if (minutes > 0 && mayUseAds()) {
        await hydrate();
        deadline = Math.max(Date.now(), deadline) + minutes * 60_000;
        setExpiresAt(deadline);
        setNow(Date.now());
        await bridge?.setSessionDeadline(deadline).catch(() => {});
        // Don't make VPN availability depend on disk writes.
        saveDeadline(deadline);
        if (selected != null) {
          await connect(selected.country, selected.relayId);
        }
      }
    } finally {
      targetRef.current = null;
      running.current = false;
      if (mounted.current) {
        setTarget(null);
        setProgress(null);
      }
      if (active() && initializedSuccessfully) {
        bridge?.loadRewardedAd(rewardedPlacementId).catch(() => {});
        if (interstitialPlacementId !== rewardedPlacementId) {
          bridge?.loadRewardedAd(interstitialPlacementId).catch(() => {});
        }
      }
    }
  };

  return {
    adsEnabled,
    adStatus,
    bannerPlacement:
      adsEnabled && !maintenance && readyKey === key
        ? ads.bannerPlacementId
        : '',
    remaining: Math.max(0, Math.ceil((expiresAt - now) / 1000)),
    target,
    progress,
    now,
    maintenance,
    requestConnect,
    close,
    earn,
    ads,
  };
}
