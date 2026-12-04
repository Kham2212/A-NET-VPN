package com.openrung.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.common.LifecycleState
import com.openrung.vpn.AccessDeadline
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions

internal class UnityAdsModule(
    private val context: ReactApplicationContext,
    private val initialization: UnityAdsInitialization,
) : ReactContextBaseJavaModule(context) {
    private val ready = mutableSetOf<String>()
    private val loading = mutableMapOf<String, MutableList<Promise>>()
    private var showing = false
    private val statuses = mutableMapOf<String, String>()

    override fun getName() = "UnityAdsModule"

    @ReactMethod
    fun initialize(gameId: String, testMode: Boolean, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            initialization.initialize(context.applicationContext, gameId, testMode) { promise.resolve(it) }
        }
    }

    @ReactMethod
    fun getRewardedStatus(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        promise.resolve(
            if (initialization.status == "READY") statuses[placementId] ?: "READY"
            else initialization.status,
        )
    }

    @ReactMethod
    fun loadRewardedAd(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        // Coalesce calls even while initializing, then release all callers on load or failure.
        val waiters = loading.getOrPut(placementId) { mutableListOf() }
        waiters.add(promise)
        if (waiters.size > 1) return@runOnUiQueueThread
        initialization.whenReady { ok ->
            if (ok && !showing) load(placementId) else resolveLoad(placementId, false)
        }
    }

    private fun resolveLoad(placementId: String, ok: Boolean) {
        loading.remove(placementId)?.forEach { it.resolve(ok) }
    }

    private fun load(placementId: String) {
        if (placementId in ready) {
            resolveLoad(placementId, true)
            return
        }
        val request = loading[placementId]
        fun finish(ok: Boolean, status: String) = context.runOnUiQueueThread {
            if (loading[placementId] !== request) return@runOnUiQueueThread
            if (ok) ready.add(placementId)
            statuses[placementId] = status
            resolveLoad(placementId, ok)
        }
        statuses[placementId] = "LOADING"
        try {
            UnityAds.load(placementId, object : IUnityAdsLoadListener {
                override fun onUnityAdsAdLoaded(id: String) = finish(true, "LOADED")
                override fun onUnityAdsFailedToLoad(id: String, error: UnityAds.UnityAdsLoadError, message: String) = finish(false, error.name)
            })
        } catch (_: RuntimeException) { finish(false, "LOAD_FAILED") }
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
            context.lifecycleState != LifecycleState.RESUMED || showing || !ready.remove(id)
        ) {
            statuses[id] = "SHOW_UNAVAILABLE"
            resolve("unavailable")
            return@runOnUiQueueThread
        }
        showing = true
        statuses[id] = "SHOWING"
        var resolved = false
        fun finish(result: String, status: String = result.uppercase()) = context.runOnUiQueueThread {
            if (resolved) return@runOnUiQueueThread
            resolved = true
            showing = false
            statuses[id] = status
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
