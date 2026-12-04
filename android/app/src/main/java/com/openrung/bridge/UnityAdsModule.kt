package com.openrung.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.openrung.vpn.AccessDeadline
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions

class UnityAdsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    private val ready = mutableSetOf<String>()
    private val loading = mutableMapOf<String, MutableList<Promise>>()
    private var showing = false
    private var identity: Pair<String, Boolean>? = null
    private var initialized = false
    private val initializing = mutableListOf<Promise>()

    override fun getName() = "UnityAdsModule"

    @ReactMethod
    fun initialize(gameId: String, testMode: Boolean, promise: Promise) = context.runOnUiQueueThread {
        val requested = gameId to testMode
        if (identity != null && identity != requested) {
            promise.resolve(false)
            return@runOnUiQueueThread
        }
        if (initialized) {
            promise.resolve(true)
            return@runOnUiQueueThread
        }
        initializing.add(promise)
        if (initializing.size > 1) return@runOnUiQueueThread
        identity = requested
        fun finish(ok: Boolean) = context.runOnUiQueueThread {
            initialized = ok
            if (!ok) identity = null
            initializing.forEach { it.resolve(ok) }
            initializing.clear()
        }
        try {
            UnityAds.initialize(context.applicationContext, gameId, testMode, object : IUnityAdsInitializationListener {
                override fun onInitializationComplete() = finish(true)
                override fun onInitializationFailed(error: UnityAds.UnityAdsInitializationError, message: String) = finish(false)
            })
        } catch (_: RuntimeException) { finish(false) }
    }

    @ReactMethod
    fun loadRewardedAd(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        if (!initialized || showing) {
            promise.resolve(false)
            return@runOnUiQueueThread
        }
        if (placementId in ready) {
            promise.resolve(true)
            return@runOnUiQueueThread
        }
        val waiters = loading.getOrPut(placementId) { mutableListOf() }
        waiters.add(promise)
        if (waiters.size > 1) return@runOnUiQueueThread
        fun finish(ok: Boolean) = context.runOnUiQueueThread {
            if (ok) ready.add(placementId)
            loading.remove(placementId)?.forEach { it.resolve(ok) }
        }
        try {
            UnityAds.load(placementId, object : IUnityAdsLoadListener {
                override fun onUnityAdsAdLoaded(id: String) = finish(true)
                override fun onUnityAdsFailedToLoad(id: String, error: UnityAds.UnityAdsLoadError, message: String) = finish(false)
            })
        } catch (_: RuntimeException) { finish(false) }
    }

    @ReactMethod
    fun showRewardedAd(placementId: String, promise: Promise) =
        show(placementId) { promise.resolve(it == "completed") }

    @ReactMethod
    fun showRewardedResult(placementId: String, promise: Promise) =
        show(placementId) { promise.resolve(it) }

    private fun show(id: String, resolve: (String) -> Unit) = context.runOnUiQueueThread {
        val activity = context.currentActivity
        if (activity == null || activity.isFinishing || showing || !ready.remove(id)) {
            resolve("unavailable")
            return@runOnUiQueueThread
        }
        showing = true
        fun finish(result: String) = context.runOnUiQueueThread {
            showing = false
            resolve(result)
        }
        try {
            UnityAds.show(activity, id, UnityAdsShowOptions(), object : IUnityAdsShowListener {
                override fun onUnityAdsShowStart(placementId: String) = Unit
                override fun onUnityAdsShowClick(placementId: String) = Unit
                override fun onUnityAdsShowFailure(placementId: String, error: UnityAds.UnityAdsShowError, message: String) = finish("unavailable")
                override fun onUnityAdsShowComplete(placementId: String, state: UnityAds.UnityAdsShowCompletionState) =
                    finish(if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) "completed" else "skipped")
            })
        } catch (_: RuntimeException) { finish("unavailable") }
    }

    @ReactMethod
    fun setSessionDeadline(expiresAt: Double, promise: Promise) = context.runOnUiQueueThread {
        AccessDeadline.set(expiresAt.toLong())
        promise.resolve(null)
    }
}
