package com.openclaw.android

import android.webkit.JavascriptInterface
import com.google.gson.Gson
import com.google.gson.JsonObject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Compatibility adapter only; product operations live in NativeActions. */
class AssistantBridge(
    activity: MainActivity,
    private val events: NativeEventSink,
) {
    private val gson = Gson()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val actions =
        NativeActions(
            activity,
            events,
            object : NativeActionHost {
                override suspend fun dictate(preferOffline: Boolean) = activity.dictate(preferOffline)

                override fun applyAppearance(theme: String) = activity.applyAppearance(theme)

                override fun chooseBackupDocument(mode: String) = activity.chooseBackupDocument(mode)

                override fun consumeNotificationRoute() = activity.consumeNotificationRoute()
            },
        )

    @JavascriptInterface
    fun request(
        id: String,
        operation: String,
        arguments: String,
    ) {
        if (!id.matches(Regex("[a-zA-Z0-9_-]{1,100}")) || arguments.length > 1_048_576) return
        scope.launch {
            val result =
                runCatching {
                    actions.execute(
                        operation,
                        gson.fromJson(arguments, JsonObject::class.java) ?: JsonObject(),
                    )
                }
            events.emit(
                "assistant_result",
                if (result.isSuccess) {
                    mapOf("id" to id, "value" to result.getOrNull())
                } else {
                    mapOf("id" to id, "error" to "This action could not finish. Check the runtime status and retry.")
                },
            )
        }
    }

    fun close() {
        scope.cancel()
    }
}
