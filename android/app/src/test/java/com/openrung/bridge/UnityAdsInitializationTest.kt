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
import java.util.concurrent.TimeUnit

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
        gate.initialize(activity, " 800487776 ", true) { results.add(it) }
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
        val original = listeners.single()
        original.onInitializationFailed(UnityAds.UnityAdsInitializationError.INTERNAL_ERROR, "SDK initialization timed out")
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INIT_FAILED: INTERNAL_ERROR - SDK initialization timed out", gate.status)
        assertEquals(listOf(false, false), results)

        gate.initialize(activity, "800487776", true) { results.add(it) }
        original.onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INITIALIZING", gate.status)
        listeners.drop(1).single().onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(listOf(false, false, true), results)
        assertEquals("READY", gate.status)
    }

    @Test fun missingSdkClassDoesNotCrashOrLeaveRequestsPending() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val results = mutableListOf<Boolean>()
        val gate = UnityAdsInitialization { _, _, _, _ ->
            throw NoClassDefFoundError("SDK dependency unavailable")
        }
        gate.whenReady { results.add(it) }
        gate.initialize(activity, "800487776", false) { results.add(it) }
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INIT_FAILED: NoClassDefFoundError - SDK dependency unavailable", gate.status)
        assertEquals(listOf(false, false), results)
    }

    @Test fun missingSdkErrorCodeStillReportsTheFullMessage() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val results = mutableListOf<Boolean>()
        val gate = UnityAdsInitialization { _, _, _, listener ->
            listener.onInitializationFailed(null, "First line\nSecond line")
        }
        gate.initialize(activity, "800487776", false) { results.add(it) }
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INIT_FAILED: UNKNOWN - First line\nSecond line", gate.status)
        assertEquals(listOf(false), results)
    }

    @Test fun blankGameIdDoesNotReachTheSdk() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val results = mutableListOf<Boolean>()
        val gate = UnityAdsInitialization { _, _, _, _ -> error("SDK should not be called") }
        gate.initialize(activity, "   ", false) { results.add(it) }
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INIT_FAILED: INVALID_ARGUMENT - Unity Game ID is empty", gate.status)
        assertEquals(listOf(false), results)
    }

    @Test fun stalledInitializationReleasesWaitersAndIgnoresLateCallbacks() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        val results = mutableListOf<Boolean>()
        val listeners = mutableListOf<IUnityAdsInitializationListener>()
        val gate = UnityAdsInitialization { _, _, _, listener -> listeners.add(listener) }
        gate.initialize(activity, "800487776", false) { results.add(it) }
        gate.whenReady { results.add(it) }
        shadowOf(Looper.getMainLooper()).idleFor(20, TimeUnit.SECONDS)
        assertEquals("INIT_FAILED: TIMEOUT", gate.status)
        assertEquals(listOf(false, false), results)
        gate.initialize(activity, "800487776", false) { results.add(it) }
        listeners.first().onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("INITIALIZING", gate.status)
        listeners.last().onInitializationComplete()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("READY", gate.status)
        assertEquals(listOf(false, false, true), results)
    }
}
