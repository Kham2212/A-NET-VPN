package com.openrung.bridge

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.UnityAds

internal object UnityAdsDefaults {
    const val GAME_ID = "800459917"
    const val TEST_MODE = false
    const val REWARDED = "BP_Rewarded_Android"
    const val INTERSTITIAL = "BP_Interstitial_Android"
    const val BANNER = "BP_Banner_Android"
}

/** Process-wide startup and placement cache; all operations run on the main thread. */
internal class UnityAdsRuntime(
    val initialization: UnityAdsInitialization = UnityAdsInitialization(),
    private val loadAd: (String, IUnityAdsLoadListener) -> Unit =
        { placement, listener -> UnityAds.load(placement, listener) },
) {
    private val main = Handler(Looper.getMainLooper())
    private val ready = mutableSetOf<String>()
    private val loading = mutableMapOf<String, MutableList<(Boolean) -> Unit>>()
    private val loadTimeouts = mutableMapOf<String, Runnable>()
    private var started = false
    var showing = false
    private val statuses = mutableMapOf<String, String>()

    private fun preferences(context: Context) =
        context.getSharedPreferences("unity-ads-startup", Context.MODE_PRIVATE)

    fun start(context: Context) {
        if (started) return
        started = true
        val saved = preferences(context)
        val gameId = saved.getString("game-id", null) ?: UnityAdsDefaults.GAME_ID
        val testMode = saved.getBoolean("test-mode", UnityAdsDefaults.TEST_MODE)
        initialization.initialize(context, gameId, testMode) { ok ->
            if (ok) {
                load(UnityAdsDefaults.REWARDED)
                load(UnityAdsDefaults.INTERSTITIAL)
            }
        }
    }

    fun configure(context: Context, gameId: String, testMode: Boolean, callback: (Boolean) -> Unit) {
        val id = gameId.trim()
        if (id.isNotEmpty()) {
            val saved = preferences(context)
            if (id == UnityAdsDefaults.GAME_ID && testMode == UnityAdsDefaults.TEST_MODE) {
                if (saved.contains("game-id")) saved.edit().clear().apply()
            } else if (saved.getString("game-id", null) != id || saved.getBoolean("test-mode", false) != testMode) {
                saved.edit().putString("game-id", id).putBoolean("test-mode", testMode).apply()
            }
        }
        initialization.initialize(context, id, testMode, callback)
    }

    fun consume(placementId: String): Boolean = ready.remove(placementId)
    fun status(placementId: String): String = statuses[placementId] ?: "READY"
    fun report(placementId: String, status: String) { statuses[placementId] = status }

    fun load(placementId: String, callback: (Boolean) -> Unit = {}) {
        // Coalesce calls even while initializing, then release all callers on load or failure.
        val waiters = loading.getOrPut(placementId) { mutableListOf() }
        waiters.add(callback)
        if (waiters.size > 1) return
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
                if (ok && !showing) loadFromSdk(placementId) else resolveLoad(placementId, false)
            }
        }
    }

    private fun resolveLoad(placementId: String, ok: Boolean) {
        loadTimeouts.remove(placementId)?.let { main.removeCallbacks(it) }
        loading.remove(placementId)?.forEach { it(ok) }
    }

    private fun loadFromSdk(placementId: String) {
        if (placementId in ready) {
            resolveLoad(placementId, true)
            return
        }
        val request = loading[placementId]
        fun finish(ok: Boolean, status: String) {
            main.post {
                if (loading[placementId] !== request) return@post
                if (ok) ready.add(placementId)
                statuses[placementId] = status
                resolveLoad(placementId, ok)
            }
        }
        statuses[placementId] = "LOADING"
        try {
            loadAd(placementId, object : IUnityAdsLoadListener {
                override fun onUnityAdsAdLoaded(id: String) = finish(true, "LOADED")
                override fun onUnityAdsFailedToLoad(id: String, error: UnityAds.UnityAdsLoadError?, message: String?) = finish(false, error?.name ?: "LOAD_FAILED")
            })
        } catch (_: RuntimeException) { finish(false, "LOAD_FAILED") }
        catch (_: LinkageError) { finish(false, "LOAD_FAILED") }
    }

}
