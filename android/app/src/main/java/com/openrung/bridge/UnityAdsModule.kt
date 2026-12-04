package com.openrung.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.common.LifecycleState
import com.openrung.vpn.AccessDeadline
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions

internal class UnityAdsModule(
    private val context: ReactApplicationContext,
    private val runtime: UnityAdsRuntime,
) : ReactContextBaseJavaModule(context) {
    private val initialization get() = runtime.initialization
    private var initializationOverride: String? = null
    private var initializationRequest = 0

    override fun getName() = "UnityAdsModule"

    @ReactMethod
    fun initialize(gameId: String, testMode: Boolean, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val request = ++initializationRequest
            initializationOverride = null
            runtime.configure(context.applicationContext, gameId, testMode) {
                if (request == initializationRequest) {
                    initializationOverride = if (!it &&
                        (initialization.status == "READY" || initialization.status == "INITIALIZING")
                    ) "INIT_FAILED: CONFIGURATION_CHANGED - Restart the app to apply the new Unity configuration" else null
                }
                promise.resolve(it)
            }
        }
    }

    @ReactMethod
    fun getRewardedStatus(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        promise.resolve(
            if (initializationOverride != null) initializationOverride
            else if (initialization.status == "READY") runtime.status(placementId)
            else initialization.status,
        )
    }

    @ReactMethod
    fun loadRewardedAd(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        runtime.load(placementId) { promise.resolve(it) }
    }

    @ReactMethod
    fun showRewardedAd(placementId: String, promise: Promise) =
        show(placementId) { promise.resolve(it == "completed") }

    @ReactMethod
    fun showRewardedResult(placementId: String, promise: Promise) =
        show(placementId) { promise.resolve(it) }

    private fun show(id: String, resolve: (String) -> Unit) = context.runOnUiQueueThread {
        val activity = context.currentActivity
        if (activity == null || activity.isFinishing || activity.isDestroyed ||
            context.lifecycleState != LifecycleState.RESUMED || runtime.showing || !runtime.consume(id)
        ) {
            runtime.report(id, "SHOW_UNAVAILABLE")
            resolve("unavailable")
            return@runOnUiQueueThread
        }
        runtime.showing = true
        runtime.report(id, "SHOWING")
        var resolved = false
        fun finish(result: String, status: String = result.uppercase()) = context.runOnUiQueueThread {
            if (resolved) return@runOnUiQueueThread
            resolved = true
            runtime.showing = false
            runtime.report(id, status)
            resolve(result)
        }
        try {
            UnityAds.show(activity, id, UnityAdsShowOptions(), object : IUnityAdsShowListener {
                override fun onUnityAdsShowStart(placementId: String) = Unit
                override fun onUnityAdsShowClick(placementId: String) = Unit
                override fun onUnityAdsShowFailure(placementId: String, error: UnityAds.UnityAdsShowError, message: String) = finish("unavailable", error.name)
                override fun onUnityAdsShowComplete(placementId: String, state: UnityAds.UnityAdsShowCompletionState) =
                    finish(if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) "completed" else "skipped")
            })
        } catch (_: RuntimeException) { finish("unavailable", "SHOW_FAILED") }
    }

    @ReactMethod
    fun setSessionDeadline(expiresAt: Double, promise: Promise) = context.runOnUiQueueThread {
        AccessDeadline.set(expiresAt.toLong())
        promise.resolve(null)
    }
}
