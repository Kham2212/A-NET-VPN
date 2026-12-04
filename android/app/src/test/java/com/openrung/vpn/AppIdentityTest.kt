package com.openrung.vpn

import android.app.Application
import com.openrung.BuildConfig
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], application = Application::class)
class AppIdentityTest {
    @Test
    fun `VPN commands target the service with application scoped actions`() {
        val context = RuntimeEnvironment.getApplication()
        val commands = listOf(
            OpenRungVpnService.connectIntent(context, "https://example.invalid", "FI", "relay-1") to "CONNECT",
            OpenRungVpnService.disconnectIntent(context) to "DISCONNECT",
            OpenRungVpnService.reapplyIntent(context) to "REAPPLY",
        )
        for ((intent, action) in commands) {
            assertEquals("${BuildConfig.APPLICATION_ID}.action.$action", intent.action)
            assertEquals(context.packageName, intent.component?.packageName)
            assertEquals(OpenRungVpnService::class.java.name, intent.component?.className)
        }
    }
}
