import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  PanResponder,
  Pressable,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';

import {
  AccessBanner,
  AccessTimer,
  UnlockAccessSheet,
} from '../components/RewardedAccess';
import { useRewardedAccess } from '../state/useRewardedAccess';
import { ConnectCard } from '../components/ConnectCard';
import { ExitNodeMap } from '../components/ExitNodeMap';
import { MapStatusChip } from '../components/MapStatusChip';
import { RecentsSection } from '../components/RecentsSection';
import { RelayList } from '../components/RelayList';
import { ServerSelector } from '../components/ServerSelector';
import { UpdateBanner } from '../components/UpdateBanner';
import { ViewModeToggle } from '../components/ViewModeToggle';
import { APP_UPDATE_URL } from '../config';
import {
  nativeErrorText,
  resolveLanguage,
  useLanguage,
  useStrings,
} from '../i18n';
import {
  homeSidePanelWidth,
  layout,
  useTabSceneInsets,
  useWideLayout,
} from '../layout';
import { connectedRelayLngLat, sessionRecent } from '../model/exitNode';
import { pickLocalizedText } from '../model/updateStatus';
import {
  hydrateHomeViewMode,
  refreshDirectory,
  setHomeViewMode,
  useAppSelector,
  type AppState,
} from '../state/store';
import { dismissUpdateBanner, dismissUpdateNotice } from '../state/updateCheck';
import { useVpnActions } from '../state/useVpnState';
import { vpnColors, tokens } from '../theme';

/**
 * Everything the home screen renders EXCEPT `native.logLines`: log lines change far more often
 * than anything here (each one used to re-render the whole map tree), and only the Debug screen
 * shows them. `useAppSelector`'s shallow comparison skips those events entirely.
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
    homeViewMode: current.homeViewMode,
    connectedAtMs: current.connectedAtMs,
    update: current.update,
  };
}

export function MainScreen(): React.JSX.Element {
  const insets = useTabSceneInsets();
  const wide = useWideLayout();
  const frame = useSafeAreaFrame();
  const s = useStrings();
  const [expanded, setExpanded] = useState(false);
  const sheetGesture = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > 8 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (Math.abs(gesture.dy) > 20) {
            setExpanded(gesture.dy < 0);
          }
        },
      }),
    [],
  );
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
    homeViewMode,
    connectedAtMs,
    update,
  } = useAppSelector(selectMainScreenState);
  const isConnected = status === 'connected';
  const isWorking =
    status === 'preparing' ||
    status === 'connecting' ||
    status === 'disconnecting';
  const access = useRewardedAccess(prepareAndConnect, isConnected, disconnect);
  const requestConnect = access.requestConnect;
  const accessSheet = <UnlockAccessSheet access={access} />;
  const adBanner =
    access.bannerPlacement &&
    frame.width - insets.left - insets.right >= 320 ? (
      <AccessBanner
        key={access.bannerPlacement}
        placement={access.bannerPlacement}
      />
    ) : null;
  const accessTimer =
    isConnected && access.adsEnabled ? <AccessTimer access={access} /> : null;
  const isListMode = homeViewMode === 'list';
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

  // Populate the exit-node map directory when the home screen is shown (no-op once loaded)
  // and restore the persisted map/list presentation.
  useEffect(() => {
    refreshDirectory();
    hydrateHomeViewMode();
  }, []);

  const onToggle = useCallback(() => {
    if (isConnected || isWorking) {
      disconnect().catch(() => {
        // Failures surface through the mirrored native state / debug console.
      });
    } else {
      // null target country = let the broker pick any relay.
      requestConnect(null).catch(() => {
        // Same: connect failures are reported via openrungStateChanged events.
      });
    }
  }, [isConnected, isWorking, disconnect, requestConnect]);

  const onConnectRegion = useCallback(
    (countryCode: string) => {
      // Same flow as the button; works even while already connected (switch).
      requestConnect(countryCode).catch(() => {
        // Reported via events.
      });
    },
    [requestConnect],
  );

  const onConnectRelay = useCallback(
    (relayId: string, countryCode: string) => {
      // Picked from an expanded multi-relay location in the list: pin that exact relay.
      requestConnect(countryCode, relayId).catch(() => {
        // Reported via events.
      });
    },
    [requestConnect],
  );

  const onRetryDirectory = useCallback(() => {
    refreshDirectory(true);
  }, []);

  // Recents pin an exact relay, so a pill whose relay has left the broker's list would fail the
  // connect outright. Hand RecentsSection the ids the directory currently knows so it can drop
  // those pills — and null while the directory is unloaded/failed, where absence proves nothing
  // and hiding would empty the row exactly when the network is least reachable.
  const liveRelayIds = useMemo(
    () =>
      directoryStatus === 'loaded'
        ? new Set(
            availableRegions.flatMap(region =>
              region.relays.map(relay => relay.id),
            ),
          )
        : null,
    [directoryStatus, availableRegions],
  );

  const relayCount = useMemo(
    () => availableRegions.reduce((sum, region) => sum + region.nodeCount, 0),
    [availableRegions],
  );

  const onOpenUpdate = useCallback(() => {
    // Pinned destination only — never a manifest-supplied URL (see APP_UPDATE_URL).
    Linking.openURL(APP_UPDATE_URL).catch(() => {
      // Best-effort: ignore devices without a browser handler.
    });
  }, []);

  // Retire the already-published 1.0.0 announcement, including cached manifests.
  const notice =
    update.notice?.id === '2026-11-release-1.0.0' ? null : update.notice;
  const onOpenNoticeUrl = useCallback(() => {
    if (notice?.url != null) {
      Linking.openURL(notice.url).catch(() => {
        // Best-effort.
      });
    }
  }, [notice]);

  const header = (
    <>
      <View style={styles.header} pointerEvents="box-none">
        <Text accessibilityRole="header" style={styles.wordmark}>
          A NET
        </Text>
        <MapStatusChip
          directoryStatus={directoryStatus}
          relayCount={relayCount}
          onRetry={onRetryDirectory}
          style={styles.headerChip}
        />
      </View>
    </>
  );

  const banner = directoryClockSkew ? (
    // Nothing works until the clock is fixed, so this outranks the update and notice cards.
    <UpdateBanner
      style={[styles.updateBanner, layout.column]}
      level="warn"
      title={s.clockWarningTitle}
      body={s.clockWarningBody}
      dismissLabel={s.clockWarningRetry}
      onDismiss={onRetryDirectory}
    />
  ) : update.tier === 'notify' && update.latestVersion != null ? (
    <UpdateBanner
      style={[styles.updateBanner, layout.column]}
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
      style={[styles.updateBanner, layout.column]}
      level={notice.level}
      title={pickLocalizedText(notice.title, locale)}
      body={pickLocalizedText(notice.body, locale)}
      primaryLabel={notice.url != null ? s.noticeLearnMore : undefined}
      onPrimary={notice.url != null ? onOpenNoticeUrl : undefined}
      dismissLabel={s.noticeDismiss}
      onDismiss={() => dismissUpdateNotice(notice.id)}
    />
  ) : null;

  const recentsSection = (
    <RecentsSection
      recents={recents}
      liveRelayIds={liveRelayIds}
      onPress={onConnectRelay}
    />
  );

  const connectCard = (
    <ConnectCard
      status={status}
      relayName={relayName}
      relayLocation={relayLabel}
      relayCountryCode={relayCountryCode}
      connectedAtMs={connectedAtMs}
      errorText={errorText}
      relayClass={relayClass}
      isConnected={isConnected}
      isWorking={isWorking}
      onToggle={onToggle}
    />
  );

  const serverSelector = (
    <ServerSelector
      regions={availableRegions}
      directoryStatus={directoryStatus}
      selectedCountry={relayCountryCode}
      selectedRelayId={connectedRecent?.relayId ?? null}
      onAuto={() => {
        requestConnect(null).catch(() => {});
      }}
      onCountry={onConnectRegion}
      onRelay={onConnectRelay}
      onRetry={onRetryDirectory}
    />
  );

  const relayList = (style: StyleProp<ViewStyle>) => (
    <RelayList
      regions={availableRegions}
      directoryStatus={directoryStatus}
      onRelayPress={onConnectRelay}
      onRetry={onRetryDirectory}
      refreshing={directoryStatus === 'loading'}
      style={style}
    />
  );

  const map = (
    <ExitNodeMap
      regions={availableRegions}
      onRegionPress={onConnectRegion}
      connectedLngLat={connectedLngLat}
    />
  );

  if (wide) {
    // Wide windows: the controls dock in a side panel and the map fills the rest, so the
    // relay list and the map are both on screen and the MAP/LIST toggle has nothing to do.
    const panelWidth = homeSidePanelWidth(frame.width);
    return (
      <View style={styles.root}>
        <View style={[styles.mapArea, { left: insets.left + panelWidth }]}>
          {map}
        </View>
        <View
          style={[
            styles.sidePanel,
            {
              left: insets.left,
              width: panelWidth,
              paddingTop: insets.top + 24,
              paddingBottom: insets.bottom + 20,
            },
          ]}
        >
          {header}
          {banner}
          <ScrollView
            style={styles.sidePanelScroll}
            contentContainerStyle={styles.sidePanelControls}
          >
            {connectCard}
            {accessTimer}
            {serverSelector}
            {recentsSection}
          </ScrollView>
          {adBanner}
        </View>
        {accessSheet}
      </View>
    );
  }

  const availableHeight = Math.max(
    0,
    frame.height - insets.top - insets.bottom,
  );
  const mapHeight = Math.round(
    availableHeight * (expanded && !isListMode ? 0.23 : 0.46),
  );
  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <View style={[styles.mapPane, { height: insets.top + mapHeight }]}>
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden={isListMode}
          importantForAccessibility={
            isListMode ? 'no-hide-descendants' : 'auto'
          }
        >
          {map}
        </View>
        <View
          style={[
            styles.mapOverlay,
            {
              paddingTop: insets.top + 10,
              paddingLeft: insets.left + 18,
              paddingRight: insets.right + 18,
            },
          ]}
          pointerEvents="box-none"
        >
          {header}
          <ViewModeToggle
            mode={homeViewMode}
            onChange={setHomeViewMode}
            style={styles.viewToggle}
          />
          {isListMode && relayList(styles.list)}
        </View>
      </View>
      <View
        style={[
          styles.sheet,
          {
            paddingLeft: insets.left + tokens.edge,
            paddingRight: insets.right + tokens.edge,
          },
        ]}
      >
        <View {...sheetGesture.panHandlers}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              expanded ? 'Collapse VPN panel' : 'Expand VPN panel'
            }
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(value => !value)}
            style={styles.handleTarget}
          >
            <View style={styles.handle} />
          </Pressable>
        </View>
        <ScrollView
          style={layout.column}
          contentContainerStyle={styles.bottomStack}
          nestedScrollEnabled
        >
          {banner}
          {connectCard}
          {accessTimer}
          {serverSelector}
          {recentsSection}
        </ScrollView>
        {adBanner}
      </View>
      {accessSheet}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: vpnColors.canvas },
  mapPane: { backgroundColor: vpnColors.canvas },
  mapOverlay: { ...StyleSheet.absoluteFill, paddingBottom: 8 },
  mapArea: { ...StyleSheet.absoluteFill },
  sidePanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    paddingHorizontal: 24,
    backgroundColor: vpnColors.sheet,
    borderRightWidth: 1,
    borderRightColor: vpnColors.border,
  },
  sidePanelScroll: { marginTop: 16 },
  sidePanelControls: { gap: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerChip: { maxWidth: 180 },
  wordmark: {
    color: vpnColors.text,
    fontWeight: '800',
    fontSize: 23,
    letterSpacing: 1.4,
  },
  updateBanner: { marginVertical: 8 },
  viewToggle: { marginTop: 8 },
  list: { flex: 1, marginTop: 6 },
  sheet: {
    flex: 1,
    marginTop: -12,
    backgroundColor: vpnColors.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: vpnColors.border,
    overflow: 'hidden',
  },
  handleTarget: { alignItems: 'center', justifyContent: 'center', height: 30 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#58657A' },
  bottomStack: { gap: 16, paddingBottom: 16 },
});
