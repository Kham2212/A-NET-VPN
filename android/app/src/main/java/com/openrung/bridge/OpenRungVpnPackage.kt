package com.openrung.bridge

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

internal class OpenRungVpnPackage(private val unityAds: UnityAdsRuntime) : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(
            OpenRungVpnModule(reactContext),
            OpenRungBrokerModule(reactContext),
            OpenRungApkShareModule(reactContext),
            OpenRungAppListModule(reactContext),
            UnityAdsModule(reactContext, unityAds),
        )

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        listOf(UnityAdsBannerManager(unityAds.initialization))
}
