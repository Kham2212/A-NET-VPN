package com.openrung.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.common.LifecycleState
import android.os.Handler
import android.os.Looper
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
    private val loadTimeouts = mutableMapOf<String, Runnable>()
    private val main = Handler(Looper.getMainLooper())
    private var showing = false
    private val statuses = mutableMapOf<String, String>()
    private var initializationOverride: String? = null
    private var initializationRequest = 0

    override fun getName() = "UnityAdsModule"

    @ReactMethod
    fun initialize(gameId: String, testMode: Boolean, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            val request = ++initializationRequest
            initializationOverride = null
            initialization.initialize(context.applicationContext, gameId, testMode) {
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
            else if (initialization.status == "READY") statuses[placementId] ?: "READY"
            else initialization.status,
        )
    }

    @ReactMethod
    fun loadRewardedAd(placementId: String, promise: Promise) = context.runOnUiQueueThread {
        // Coalesce calls even while initializing, then release all callers on load or failure.
        val waiters = loading.getOrPut(placementId) { mutableListOf() }
        waiters.add(promise)
        if (waiters.size > 1) return@runOnUiQueueThread
        val timeout = Runnable {
            if (loading[placementId] === waiters) {
                statuses[placementId] = "LOAD_TIMEOUT"
                resolveLoad(placementId, false)
            }
        }
        loadTimeouts[placementId] = timeout
        main.postDelayed(timeout, 20_000)
        initialization.whenReady { ok ->
            if (loading[placementId] === waiters) {
                if (ok && !showing) load(placementId) else resolveLoad(placementId, false)
            }
        }
    }

    private fun resolveLoad(placementId: String, ok: Boolean) {
        loadTimeouts.remove(placementId)?.let { main.removeCallbacks(it) }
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
