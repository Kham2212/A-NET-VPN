package com.openrung.vpn

import android.os.Handler
import android.os.Looper

/** Process-local deadline. The app restores the persisted entitlement before connecting. */
internal object AccessDeadline {
    private val handler = Handler(Looper.getMainLooper())
    private var expiresAt = 0L
    private var onExpired: (() -> Unit)? = null
    private val check = Runnable { schedule() }

    fun set(deadline: Long) {
        expiresAt = deadline
        schedule()
    }

    fun attach(listener: () -> Unit) {
        onExpired = listener
        // Let onStartCommand dispatch before handling a deadline that just elapsed.
        handler.post(check)
    }

    fun detach() {
        onExpired = null
        handler.removeCallbacks(check)
    }

    private fun schedule() {
        handler.removeCallbacks(check)
        val listener = onExpired ?: return
        if (expiresAt == 0L) return
        val remaining = expiresAt - System.currentTimeMillis()
        if (remaining <= 0) listener() else handler.postDelayed(check, remaining)
    }
}
