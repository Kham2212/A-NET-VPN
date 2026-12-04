import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  requireNativeComponent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { unityAds } from '../state/rewardedAccess';
import type { useRewardedAccess } from '../state/useRewardedAccess';

type Access = ReturnType<typeof useRewardedAccess>;
interface BannerProps extends ViewProps {
  placementId: string;
  onBannerFill: (event: NativeSyntheticEvent<{ filled: boolean }>) => void;
}

const Banner = unityAds
  ? requireNativeComponent<BannerProps>('UnityAdsBannerView')
  : null;

export function AccessBanner({ placement }: { placement: string }) {
  if (!Banner || !placement) {
    return null;
  }
  return <BannerSlot key={placement} placement={placement} />;
}

function BannerSlot({ placement }: { placement: string }) {
  const [filled, setFilled] = useState(false);
  if (!Banner) return null;
  return (
    <Banner
      placementId={placement}
      onBannerFill={event => setFilled(event.nativeEvent.filled)}
      style={[styles.banner, filled ? styles.bannerFilled : styles.bannerEmpty]}
    />
  );
}

function duration(minutes: number) {
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`;
}
function durationTitle(minutes: number) {
  const amount = minutes % 60 === 0 ? minutes / 60 : minutes;
  const unit = minutes % 60 === 0 ? 'Hour' : 'Minute';
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}

export function AccessTimer({ access }: { access: Access }) {
  const seconds = access.remaining;
  const label = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map(value => String(value).padStart(2, '0'))
    .join(':');
  return (
    <View style={styles.timerRow}>
      <Text style={styles.timer}>{label} left</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          access.earn(1, true).catch(() => {});
        }}
      >
        <Text style={styles.extend}>
          +{duration(access.ads.sessionMinutesPerAd)} Ad
        </Text>
      </Pressable>
    </View>
  );
}

export function UnlockAccessSheet({ access }: { access: Access }) {
  const insets = useSafeAreaInsets();
  const { progress, ads } = access;
  if (
    (!access.target && !progress) ||
    access.maintenance ||
    !access.adsEnabled
  ) {
    return null;
  }
  // A native fullscreen ad owns interaction after loading. Hide the RN dialog while it plays.
  if (progress && progress.deadline == null) {
    return null;
  }
  const remaining =
    progress?.deadline != null
      ? Math.max(1, Math.ceil((progress.deadline - access.now) / 1000))
      : 20;

  function option(count: number, minutes: number) {
    return (
      <Pressable
        accessibilityRole="button"
        style={styles.option}
        onPress={() => {
          access.earn(count).catch(() => {});
        }}
      >
        <Text style={styles.optionTitle}>
          Get {durationTitle(minutes)} of VPN Access
        </Text>
        <Text style={styles.sub}>
          Watch {count} {count === 1 ? 'ad' : 'ads'} to connect
        </Text>
      </Pressable>
    );
  }

  return (
    <Modal
      transparent
      visible
      animationType="slide"
      onRequestClose={access.close}
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: 20 + insets.bottom }]}
        >
          <View style={styles.heading}>
            {progress ? (
              <Text accessibilityRole="header" style={styles.title}>
                Requesting AD...
              </Text>
            ) : (
              <Text accessibilityRole="header" style={styles.title}>
                Unlock Free VPN Access
              </Text>
            )}
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              onPress={access.close}
              hitSlop={12}
            >
              <Text style={styles.close}>×</Text>
            </Pressable>
          </View>
          {progress ? (
            <>
              <View style={styles.loader}>
                <ActivityIndicator color="#64ACFF" />
                <Text style={styles.timer}>{Math.min(20, remaining)}s</Text>
              </View>
              {access.adStatus ? (
                <Text style={styles.sub}>{access.adStatus}</Text>
              ) : null}
              {progress.count > 1 && (
                <Text style={styles.sub}>
                  Ad {progress.index} of {progress.count}
                </Text>
              )}
            </>
          ) : (
            <>
              {option(1, ads.sessionMinutesPerAd)}
              {ads.multiAdCount > 1 &&
                option(ads.multiAdCount, ads.multiAdMinutes)}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  banner: { alignSelf: 'center', width: 320 },
  bannerFilled: { height: 50 },
  bannerEmpty: { height: 0 },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: '#030916B3',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: '#141B29',
    borderColor: '#263958',
    borderWidth: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { flexShrink: 1, color: '#F0F6FF', fontSize: 20, fontWeight: '700' },
  close: { color: '#AABBDD', fontSize: 28 },
  option: {
    backgroundColor: '#0E1522',
    borderColor: '#2A4165',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 6,
  },
  optionTitle: { color: '#F0F6FF', fontSize: 16, fontWeight: '700' },
  sub: { color: '#AABBDD', fontSize: 14 },
  loader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#141B29',
    padding: 12,
    borderRadius: 14,
  },
  timer: { color: '#F0F6FF', fontSize: 15, fontVariant: ['tabular-nums'] },
  extend: { color: '#64ACFF', fontWeight: '700' },
});
