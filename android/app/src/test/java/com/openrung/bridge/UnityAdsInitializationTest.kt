package com.openrung.bridge

import android.app.Activity
import android.app.Application
import android.os.Looper
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.UnityAds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class UnityAdsInitializationTest {
    @Test fun queuesRequestsUntilSdkCompletesAndCoalescesInitialization() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val listeners = mutableListOf<IUnityAdsInitializationListener>()
        val results = mutableListOf<Boolean>()
        val gate = UnityAdsInitialization { context, id, testMode, listener ->
            assertSame(activity.applicationContext, context)
            assertEquals("800487776", id)
            assertTrue(testMode)
            listeners.add(listener)
        }
        gate.whenReady { results.add(it) }
        gate.initialize(activity, "800487776", true) { results.add(it) }
        gate.initialize(activity, "800487776", true) { results.add(it) }
        gate.whenReady { results.add(it) }
        assertEquals("INITIALIZING", gate.status)
        assertTrue(results.isEmpty())
        listeners.single().onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(listOf(true, true, true, true), results)
        assertEquals("READY", gate.status)
    }

    @Test fun initializationFailureReleasesQueueAndAllowsRetry() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val listeners = mutableListOf<IUnityAdsInitializationListener>()
        val results = mutableListOf<Boolean>()
        val gate = UnityAdsInitialization { _, _, _, listener -> listeners.add(listener) }
        gate.initialize(activity, "800487776", true) { results.add(it) }
        gate.whenReady { results.add(it) }
        listeners.single().onInitializationFailed(UnityAds.UnityAdsInitializationError.INTERNAL_ERROR, "not shown")
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INIT_FAILED: INTERNAL_ERROR", gate.status)
        assertEquals(listOf(false, false), results)

        gate.initialize(activity, "800487776", true) { results.add(it) }
        listeners.last().onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(listOf(false, false, true), results)
    }
}
