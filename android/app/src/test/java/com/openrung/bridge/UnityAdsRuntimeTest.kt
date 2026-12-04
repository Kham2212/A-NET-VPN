package com.openrung.bridge

import android.app.Application
import android.os.Looper
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.UnityAds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class UnityAdsRuntimeTest {
    private val context = RuntimeEnvironment.getApplication()
    private val attempts = mutableListOf<Pair<String, Boolean>>()
    private val listeners = mutableListOf<IUnityAdsInitializationListener>()
    private val loads = linkedMapOf<String, IUnityAdsLoadListener>()

    private fun runtime() = UnityAdsRuntime(
        UnityAdsInitialization { _, id, testMode, listener ->
            attempts.add(id to testMode)
            listeners.add(listener)
        },
    ) { placement, listener ->
        check(loads.put(placement, listener) == null) { "Duplicate load for $placement" }
    }

    private fun drainMain() = shadowOf(Looper.getMainLooper()).idle()

    @Test fun startupPreloadsBothDefaultsAndSharesTheCacheWithTheBridge() {
        val runtime = runtime()
        val results = mutableListOf<Boolean>()
        runtime.start(context)
        runtime.start(context)
        runtime.configure(context, "800459917", false) { results.add(it) }
        assertEquals(listOf("800459917" to false), attempts)
        assertTrue(loads.isEmpty())
        listeners.single().onInitializationComplete()
        drainMain()
        assertEquals(listOf(true), results)
        assertEquals(listOf("BP_Rewarded_Android", "BP_Interstitial_Android"), loads.keys.toList())

        val reward = "BP_Rewarded_Android"
        runtime.load(reward) { results.add(it) }
        loads.getValue(reward).onUnityAdsAdLoaded(reward)
        drainMain()
        runtime.load(reward) { results.add(it) }
        assertEquals(listOf(true, true, true), results)
        assertTrue(runtime.consume(reward))
        assertFalse(runtime.consume(reward))
    }

    @Test fun aChangedIdentityIsSavedForTheNextLaunchAfterSuccessfulInitialization() {
        val runtime = runtime()
        runtime.start(context)
        listeners.single().onInitializationComplete()
        drainMain()
        val results = mutableListOf<Boolean>()
        runtime.configure(context, "1234567", true) { results.add(it) }
        assertEquals(listOf(false), results)
        assertEquals(listOf("800459917" to false), attempts)

        val restarted = runtime()
        restarted.start(context)
        assertEquals(listOf("800459917" to false, "1234567" to true), attempts)
        restarted.configure(context, "800459917", false) {}
        runtime().start(context)
        assertEquals("800459917" to false, attempts.last())
    }

    @Test fun aChangedIdentityCanRetryWhenStartupReportsFailure() {
        val runtime = runtime()
        runtime.start(context)
        val results = mutableListOf<Boolean>()
        runtime.configure(context, "800459917", true) { results.add(it) }
        assertEquals(listOf("800459917" to false), attempts)
        listeners.single().onInitializationFailed(UnityAds.UnityAdsInitializationError.INTERNAL_ERROR, "failed")
        drainMain()
        assertEquals(listOf("800459917" to false, "800459917" to true), attempts)
        listeners.last().onInitializationComplete()
        drainMain()
        assertEquals(listOf(true), results)
    }

    @Test fun previousGameIdCanStillBeAnExplicitRemoteOverride() {
        val runtime = runtime()
        runtime.start(context)
        listeners.single().onInitializationComplete()
        drainMain()
        val results = mutableListOf<Boolean>()
        runtime.configure(context, "800487776", false) { results.add(it) }
        assertEquals(listOf(false), results)
        runtime().start(context)
        assertEquals(listOf("800459917" to false, "800487776" to false), attempts)
    }
}
