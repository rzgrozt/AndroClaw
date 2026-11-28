package com.openclaw.android

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import com.google.gson.Gson
import java.util.UUID

/** Non-exported immutable-PendingIntent boundary, following OpenClaw Android's one-shot handoff. */
class NotificationLaunchActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) {
            val route =
                runCatching {
                    Gson().fromJson(
                        intent.getStringExtra(ROUTE),
                        NotificationRoute::class.java,
                    )
                }.getOrNull()
            if (route?.valid() == true) {
                startActivity(
                    Intent(this, MainActivity::class.java)
                        .setAction(ACTION)
                        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                        .putExtra(TOKEN, NotificationLaunches.put(route)),
                )
            }
        }
        finish()
    }

    companion object {
        internal const val ROUTE = "com.androclaw.notification.ROUTE"
        internal const val TOKEN = "com.androclaw.notification.TOKEN"
        internal const val ACTION = "com.androclaw.notification.OPEN"
    }
}

internal object NotificationLaunches {
    private const val CAPACITY = 32
    private val routes = LinkedHashMap<String, NotificationRoute>()

    @Synchronized fun put(route: NotificationRoute): String {
        require(route.valid())
        while (routes.size >= CAPACITY) routes.remove(routes.keys.first())
        return UUID.randomUUID().toString().also { routes[it] = route }
    }

    @Synchronized fun take(token: String?): NotificationRoute? = routes.remove(token)
}

internal object NativeUiPresence {
    @Volatile var visible = false
}
