/**
 * Home (VPN) screen: the NordVPN-style map hero over a dark-navy canvas, with
 * a dark-slate bottom sheet carrying the protection status, the primary
 * connect action and the Quick Access relay list.
 *
 * The map is the full-screen backdrop (pan/zoom still works); a muted location
 * pin sits in the upper half and turns emerald with radar rings while native
 * reports the tunnel connected. All connection actions route through the same
 * `useVpnActions` helpers as before, so OpenRung's native bridge, relay
 * selection and split-tunnel flush are untouched.
 *
 * On wide windows the sheet docks to the leading edge and the map fills the
 * rest, so the relay list and map stay visible together.
 */
import React, { useCallback, useEffect, useMemo } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';

import { BottomSheet } from '../components/BottomSheet';
import { ConnectCard } from '../components/ConnectCard';
import { EdgeFade } from '../components/EdgeFade';
import { ExitNodeMap } from '../components/ExitNodeMap';
import { BellIcon } from '../components/Icons';
import { MapPin } from '../components/MapPin';
import { QuickAccessList } from '../components/QuickAccessList';
import { UpdateBanner } from '../components/UpdateBanner';
import { APP_UPDATE_URL } from '../config';
import {
  nativeErrorText,
  resolveLanguage,
  useLanguage,
  useStrings,
} from '../i18n';
import {
  homeSidePanelWidth,
  useTabSceneInsets,
  useWideLayout,
} from '../layout';
import { connectedRelayLngLat, sessionRecent } from '../model/exitNode';
import { pickLocalizedText } from '../model/updateStatus';
import {
  refreshDirectory,
  useAppSelector,
  type AppState,
} from '../state/store';
import { dismissUpdateBanner, dismissUpdateNotice } from '../state/updateCheck';
import { useVpnActions } from '../state/useVpnState';
import { monoFont, palette, tokens } from '../theme';

export interface MainScreenProps {
  /** Top-right bell/menu opens the Settings tab. */
  onOpenSettings?: () => void;
}

/**
 * Everything the home screen renders EXCEPT `native.logLines`: log lines change far more often
 * than anything here, and only the Debug screen shows them.
 */
function selectMainScreenState(current: AppState) {
  return {
    status: current.native.status,
    relayLabel: current.native.relayLabel,
    relayName: current.native.relayName,
    relayClass: current.native.relayClass,
    lastError: current.native.lastError,
    lastErrorCode: current.native.lastErrorCode,
    recents: current.native.recents,
    directoryStatus: current.directoryStatus,
    directoryClockSkew: current.directoryClockSkew,
    availableRegions: current.availableRegions,
    connectedAtMs: current.connectedAtMs,
    update: current.update,
  };
}

export function MainScreen({
  onOpenSettings,
}: MainScreenProps): React.JSX.Element {
  const insets = useTabSceneInsets();
  const wide = useWideLayout();
  const frame = useSafeAreaFrame();
  const s = useStrings();
  const { languageTag } = useLanguage();
  const { disconnect, prepareAndConnect } = useVpnActions();
  const {
    status,
    relayLabel,
    relayName,
    relayClass,
    lastError,
    lastErrorCode,
    recents,
    directoryStatus,
    directoryClockSkew,
    availableRegions,
    connectedAtMs,
    update,
  } = useAppSelector(selectMainScreenState);
  const isConnected = status === 'connected';
  const isWorking =
    status === 'preparing' ||
    status === 'connecting' ||
    status === 'disconnecting';
  // The flag, the map marker and the camera all come from the recents entry of this session.
  const connectedRecent = isConnected
    ? sessionRecent(relayName, relayLabel, recents)
    : null;
  const relayCountryCode = connectedRecent?.countryCode ?? null;
  const connectedLngLat = useMemo(
    () => connectedRelayLngLat(connectedRecent, availableRegions),
    [connectedRecent, availableRegions],
  );
  const errorText = nativeErrorText(s, lastError, lastErrorCode);
  const locale = resolveLanguage(languageTag);

  // Populate the exit-node map directory when the home screen is shown (no-op once loaded).
  useEffect(() => {
    refreshDirectory();
  }, []);

  const onToggle = useCallback(() => {
    if (isConnected || isWorking) {
      disconnect().catch(() => {
        // Failures surface through the mirrored native state / debug console.
      });
    } else {
      // null target country = let the broker pick any relay.
      prepareAndConnect(null).catch(() => {
        // Same: connect failures are reported via openrungStateChanged events.
      });
    }
  }, [isConnected, isWorking, disconnect, prepareAndConnect]);

  const onConnectRegion = useCallback(
    (countryCode: string) => {
      // Same flow as the button; works even while already connected (switch).
      prepareAndConnect(countryCode).catch(() => {
        // Reported via events.
      });
    },
    [prepareAndConnect],
  );

  const onAutoConnect = useCallback(() => {
    prepareAndConnect(null).catch(() => {
      // Reported via events.
    });
  }, [prepareAndConnect]);

  const onRetryDirectory = useCallback(() => {
    refreshDirectory(true);
  }, []);

  const onOpenUpdate = useCallback(() => {
    // Pinned destination only — never a manifest-supplied URL (see APP_UPDATE_URL).
    Linking.openURL(APP_UPDATE_URL).catch(() => {
      // Best-effort: ignore devices without a browser handler.
    });
  }, []);

  const notice = update.notice;
  const onOpenNoticeUrl = useCallback(() => {
    if (notice?.url != null) {
      Linking.openURL(notice.url).catch(() => {
        // Best-effort.
      });
    }
  }, [notice]);

  const header = (
    <View style={styles.header} pointerEvents="box-none">
      <Text style={styles.wordmark} accessibilityRole="header">
        {s.appName}
      </Text>
      <View style={styles.headerRight} pointerEvents="box-none">
        <View
          style={[
            styles.headerDot,
            {
              backgroundColor: isConnected
                ? palette.terminalGreen
                : palette.muted,
            },
          ]}
          accessibilityLabel={
            isConnected ? s.statusProtected : s.statusUnprotected
          }
        />
        <Pressable
          onPress={onOpenSettings}
          disabled={onOpenSettings == null}
          accessibilityRole="button"
          accessibilityLabel={s.tabSettings}
          style={({ pressed }) => [
            styles.bellButton,
            pressed && styles.bellButtonPressed,
          ]}
        >
          <BellIcon color={palette.bodyText} size={19} strokeWidth={1.9} />
        </Pressable>
      </View>
    </View>
  );

  const banner = directoryClockSkew ? (
    // Nothing works until the clock is fixed, so this outranks the update and notice cards.
    <UpdateBanner
      style={styles.banner}
      level="warn"
      title={s.clockWarningTitle}
      body={s.clockWarningBody}
      dismissLabel={s.clockWarningRetry}
      onDismiss={onRetryDirectory}
    />
  ) : update.tier === 'notify' && update.latestVersion != null ? (
    <UpdateBanner
      style={styles.banner}
      title={s.updateBannerTitle}
      body={s.updateBannerBody(update.latestVersion)}
      primaryLabel={s.updateActionNow}
      onPrimary={onOpenUpdate}
      dismissLabel={s.updateActionLater}
      onDismiss={dismissUpdateBanner}
    />
  ) : notice != null ? (
    // Broadcast notice (verified manifests only; one card at a time — the update banner
    // outranks it, and the notice returns once the banner is dismissed or acted on).
    <UpdateBanner
      style={styles.banner}
      level={notice.level}
      title={pickLocalizedText(notice.title, locale)}
      body={pickLocalizedText(notice.body, locale)}
      primaryLabel={notice.url != null ? s.noticeLearnMore : undefined}
      onPrimary={notice.url != null ? onOpenNoticeUrl : undefined}
      dismissLabel={s.noticeDismiss}
      onDismiss={() => dismissUpdateNotice(notice.id)}
    />
  ) : null;

  const connectCard = (
    <ConnectCard
      status={status}
      relayName={relayName}
      relayCountryCode={relayCountryCode}
      connectedAtMs={connectedAtMs}
      errorText={errorText}
      relayClass={relayClass}
      isConnected={isConnected}
      isWorking={isWorking}
      onToggle={onToggle}
    />
  );

  const quickAccess = (
    <QuickAccessList
      regions={availableRegions}
      directoryStatus={directoryStatus}
      onAutoConnect={onAutoConnect}
      onRegionPress={onConnectRegion}
      onRetry={onRetryDirectory}
    />
  );

  const map = (
    <ExitNodeMap
      regions={availableRegions}
      onRegionPress={onConnectRegion}
      connectedLngLat={connectedLngLat}
    />
  );

  const pin = <MapPin isConnected={isConnected} isWorking={isWorking} />;

  if (wide) {
    const panelWidth = homeSidePanelWidth(frame.width);
    return (
      <View style={styles.root}>
        <View style={[styles.mapArea, { left: insets.left + panelWidth }]}>
          {map}
          <EdgeFade />
          <View style={styles.widePinLayer} pointerEvents="none">
            {pin}
          </View>
        </View>
        <BottomSheet
          style={[
            styles.wideSheet,
            {
              left: insets.left,
              top: insets.top,
              bottom: insets.bottom,
              width: panelWidth,
            },
          ]}
        >
          {header}
          {banner}
          {connectCard}
          {quickAccess}
        </BottomSheet>
      </View>
    );
  }

  const sheetHeight = Math.min(
    Math.round(frame.height * 0.52),
    frame.height - insets.top - 132,
  );

  return (
    <View style={styles.root}>
      <View style={StyleSheet.absoluteFill}>{map}</View>
      <EdgeFade />

      <View
        style={[
          styles.headerLayer,
          {
            paddingTop: insets.top + 14,
            paddingLeft: insets.left + tokens.edge,
            paddingRight: insets.right + tokens.edge,
          },
        ]}
        pointerEvents="box-none"
      >
        {header}
      </View>

      <View
        style={[styles.pinLayer, { top: insets.top + 80 }]}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {pin}
      </View>

      <BottomSheet
        style={[
          styles.sheet,
          {
            left: insets.left,
            right: insets.right,
            bottom: insets.bottom,
            height: sheetHeight,
          },
        ]}
      >
        {banner}
        {connectCard}
        {quickAccess}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.screen,
  },
  mapArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
  },
  headerLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  wordmark: {
    color: palette.white,
    fontFamily: monoFont,
    fontWeight: '800',
    fontSize: 24,
    letterSpacing: 1.6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  bellButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 27, 41, 0.86)',
    borderWidth: 1,
    borderColor: palette.borderDim,
  },
  bellButtonPressed: {
    opacity: 0.7,
  },
  pinLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  widePinLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '26%',
    alignItems: 'center',
  },
  sheet: {
    position: 'absolute',
  },
  wideSheet: {
    position: 'absolute',
    borderBottomLeftRadius: tokens.radiusLg,
    borderBottomRightRadius: tokens.radiusLg,
    borderWidth: 1,
    borderTopWidth: 1,
  },
  banner: {
    marginTop: 2,
  },
});
