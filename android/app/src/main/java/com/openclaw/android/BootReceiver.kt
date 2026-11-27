package com.openclaw.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Boot recovery respects explicit preferences and never opens an Activity in the background. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val prefs = context.getSharedPreferences(OpenClawService.PREFS, Context.MODE_PRIVATE)
        if (prefs.getBoolean(OpenClawService.BOOT, false) && prefs.getBoolean(OpenClawService.ENABLED, false)) {
            runCatching { OpenClawService.request(context, true) }
                .onFailure { AppLogger.w("BootReceiver", "Android refused background runtime restart") }
        }
    }
}
