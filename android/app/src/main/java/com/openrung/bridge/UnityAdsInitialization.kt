package com.openrung.bridge

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.UnityAds

/** Shared by the module and view manager. All state transitions run on the main thread. */
internal class UnityAdsInitialization(
    private val start: (Context, String, Boolean, IUnityAdsInitializationListener) -> Unit =
        { context, id, testMode, listener -> UnityAds.initialize(context, id, testMode, listener) },
) {
    private val main = Handler(Looper.getMainLooper())
    private val waiters = mutableListOf<(Boolean) -> Unit>()
    private var attempt = 0
    private var identity: Pair<String, Boolean>? = null
    var status = "NOT_INITIALIZED"
        private set

    fun whenReady(callback: (Boolean) -> Unit) {
        when (status) {
            "READY" -> callback(true)
            "INITIALIZING", "NOT_INITIALIZED" -> waiters.add(callback)
            else -> callback(false)
        }
    }

    fun initialize(context: Context, gameId: String, testMode: Boolean, callback: (Boolean) -> Unit) {
        val cleanGameId = gameId.trim()
        val requested = cleanGameId to testMode
        if (identity != null && identity != requested) {
            if (status == "INITIALIZING") {
                // Unity can retry after a reported failure, but cannot switch a live identity.
                whenReady { ok ->
                    if (!ok && identity == null) initialize(context, gameId, testMode, callback)
                    else callback(false)
                }
            } else {
                callback(false)
            }
            return
        }
        if (status == "READY" || status == "INITIALIZING") {
            whenReady(callback)
            return
        }
        identity = requested
        status = "INITIALIZING"
        val generation = ++attempt
        waiters.add(callback)
        val timeout = Runnable {
            if (status == "INITIALIZING" && generation == attempt) {
                status = "INIT_FAILED: TIMEOUT"
                // The SDK may still be running; do not switch game IDs after a local timeout.
                val pending = waiters.toList()
                waiters.clear()
                pending.forEach { it(false) }
            }
        }
        main.postDelayed(timeout, 20_000)
        fun finish(ok: Boolean, result: String) {
            main.post {
                if (status != "INITIALIZING" || generation != attempt) return@post
                main.removeCallbacks(timeout)
                status = result
                // Clear the failed attempt so the next rewarded request can initialize again.
                if (!ok) identity = null
                val pending = waiters.toList()
                waiters.clear()
                pending.forEach { it(ok) }
            }
        }
        if (cleanGameId.isEmpty()) {
            finish(false, "INIT_FAILED: INVALID_ARGUMENT - Unity Game ID is empty")
            return
        }
        try {
            start(context.applicationContext, cleanGameId, testMode, object : IUnityAdsInitializationListener {
                override fun onInitializationComplete() = finish(true, "READY")
                override fun onInitializationFailed(error: UnityAds.UnityAdsInitializationError?, message: String?) {
                    val detail = message?.let { " - $it" }.orEmpty()
                    finish(false, "INIT_FAILED: ${error?.name ?: "UNKNOWN"}$detail")
                }
            })
        } catch (error: RuntimeException) {
            finish(false, "INIT_FAILED: ${error.javaClass.simpleName} - ${error.message.orEmpty()}")
        } catch (error: LinkageError) {
            finish(false, "INIT_FAILED: ${error.javaClass.simpleName} - ${error.message.orEmpty()}")
        }
    }
}
