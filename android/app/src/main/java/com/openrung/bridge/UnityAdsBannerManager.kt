package com.openrung.bridge

import android.app.Activity
import android.view.View
import android.widget.FrameLayout
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event
import com.unity3d.services.banners.BannerErrorInfo
import com.unity3d.services.banners.BannerView
import com.unity3d.services.banners.UnityBannerSize

internal class UnityAdsBannerManager(private val initialization: UnityAdsInitialization) : SimpleViewManager<UnityAdsBannerHost>() {
    override fun getName() = "UnityAdsBannerView"
    override fun createViewInstance(context: ThemedReactContext) = UnityAdsBannerHost(context, initialization)

    @ReactProp(name = "placementId")
    fun setPlacement(view: UnityAdsBannerHost, placementId: String?) = view.setPlacement(placementId)

    override fun onDropViewInstance(view: UnityAdsBannerHost) {
        view.setPlacement(null)
        super.onDropViewInstance(view)
    }

    override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
        mapOf("topBannerFill" to mapOf("registrationName" to "onBannerFill"))
}

internal class UnityAdsBannerHost(
    private val reactContext: ThemedReactContext,
    private val initialization: UnityAdsInitialization,
) : FrameLayout(reactContext) {
    private var banner: BannerView? = null
    private var placement: String? = UnityAdsDefaults.BANNER
    private var generation = 0
    private var retries = 0
    private val retry = Runnable { requestBanner() }

    fun setPlacement(placementId: String?) {
        if (placement == placementId) return
        placement = placementId
        retries = 0
        generation++
        removeCallbacks(retry)
        clear()
        if (isAttachedToWindow) requestBanner()
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        retries = 0
        requestBanner()
    }

    override fun onDetachedFromWindow() {
        generation++
        removeCallbacks(retry)
        if (banner != null) emitFill(false)
        clear()
        super.onDetachedFromWindow()
    }

    private fun requestBanner() {
        val id = placement?.takeIf { it.isNotBlank() } ?: return
        val request = ++generation
        initialization.whenReady { ok ->
            if (ok && request == generation && isAttachedToWindow) loadBanner(id)
        }
    }

    private fun loadBanner(placementId: String) {
        val activity: Activity? = reactContext.currentActivity
        if (activity == null || activity.isFinishing || activity.isDestroyed) {
            scheduleRetry()
            return
        }
        val ad = BannerView(activity, placementId, UnityBannerSize(320, 50))
        banner = ad
        ad.visibility = View.INVISIBLE
        ad.setListener(object : BannerView.Listener() {
            override fun onBannerLoaded(view: BannerView) = postFill(view, true)
            override fun onBannerFailedToLoad(view: BannerView, error: BannerErrorInfo) = postFill(view, false)
        })
        addView(ad, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, android.view.Gravity.CENTER))
        try {
            ad.load()
        } catch (_: RuntimeException) {
            postFill(ad, false)
        }
    }

    private fun postFill(view: BannerView, filled: Boolean) {
        reactContext.runOnUiQueueThread {
            if (view !== banner) return@runOnUiQueueThread
            if (filled) {
                view.visibility = View.VISIBLE
            } else {
                clear()
                scheduleRetry()
            }
            emitFill(filled)
        }
    }

    private fun emitFill(filled: Boolean) {
        val surface = UIManagerHelper.getSurfaceId(this)
        UIManagerHelper.getEventDispatcherForReactTag(reactContext, id)
            ?.dispatchEvent(BannerFillEvent(surface, id, filled))
    }

    private fun scheduleRetry() {
        // Keep a failed slot collapsed and avoid a tight loop when inventory is unavailable.
        if (retries < 2 && isAttachedToWindow && !placement.isNullOrBlank()) {
            retries++
            postDelayed(retry, 30_000L * retries)
        }
    }

    private fun clear() {
        val old = banner ?: return
        banner = null
        removeView(old)
        old.destroy()
    }
}

private class BannerFillEvent(surfaceId: Int, viewId: Int, private val filled: Boolean) :
    Event<BannerFillEvent>(surfaceId, viewId) {
    override fun getEventName() = "topBannerFill"
    override fun getEventData() = Arguments.createMap().apply { putBoolean("filled", filled) }
    override fun canCoalesce() = false
}
