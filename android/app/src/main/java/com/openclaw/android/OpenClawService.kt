package com.openclaw.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import com.google.gson.Gson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** Owns the Gateway independently of every Activity and terminal session. */
class OpenClawService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var child: Process? = null
    private var ownershipToken = ""
    private var wakeLock: PowerManager.WakeLock? = null
    private lateinit var supervisor: RuntimeSupervisor
    private lateinit var assistantNotifications: AssistantNotifications
    private lateinit var eventObserver: GatewayEventObserver
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }

    override fun onCreate() {
        super.onCreate()
        assistantNotifications = AssistantNotifications(this)
        eventObserver = GatewayEventObserver(this, scope, assistantNotifications)
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "Assistant runtime", NotificationManager.IMPORTANCE_LOW),
            )
        }
        supervisor =
            RuntimeSupervisor(
                ready = ::runtimeReady,
                occupied = { GatewayControl.probePort() },
                start = ::launchGateway,
                stop = ::stopGateway,
                alive = { child?.isAlive == true },
                healthy = ::probeHealth,
                clock = SystemClock::elapsedRealtime,
                maintenance = { RunLease.owner() in setOf(RunLease.BACKUP, RunLease.RUNTIME_CHANGE) },
            )
        supervisor.enable(prefs.getBoolean(ENABLED, false))
        startForeground(NOTIFICATION_ID, notification("Checking runtime"))
        networkCallback =
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    scope.launch {
                        supervisor.tick()
                        publish()
                    }
                }
            }.also {
                runCatching { getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(it) }
            }
        scope.launch {
            while (isActive) {
                supervisor.tick()
                publish()
                delay(POLL_MS)
            }
        }
    }

    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int,
    ): Int {
        when (intent?.action) {
            ACTION_START -> prefs.edit().putBoolean(ENABLED, true).apply()
            ACTION_PAUSE -> prefs.edit().putBoolean(ENABLED, false).apply()
        }
        scope.launch {
            supervisor.enable(prefs.getBoolean(ENABLED, false))
            updateWakeLock()
            supervisor.tick()
            publish()
        }
        return START_STICKY
    }

    private fun runtimeReady(): Boolean {
        val home = File(filesDir, "home")
        if (SetupGuard.isRunning()) return false
        if (!RunLease.tryAcquire(RunLease.RECOVERY)) return false
        try {
            // Recover even when a crash happened between the old and incoming directory renames.
            BackupHelpers.ensureClean()
            AndroidRuntimeChanges.recover(filesDir)
            if (!File(home, ".openclaw-android/.post-setup-done").isFile) return false
            AndroidBackupFiles.recover(home)
            return File(home, ".openclaw/openclaw.json").isFile
        } finally {
            RunLease.release(RunLease.RECOVERY)
        }
    }

    private fun launchGateway() {
        check(RunLease.tryAcquire(RunLease.RECOVERY)) { "A runtime operation is in progress" }
        try {
            launchPreparedGateway()
        } finally {
            RunLease.release(RunLease.RECOVERY)
        }
    }

    private fun launchPreparedGateway() {
        // Boot and APK replacement may start this service before an Activity refreshes assets.
        // This runs on the supervisor's IO dispatcher; never launch with a stale child adapter.
        BootstrapManager(this).refreshPostSetupScript()
        ownershipToken =
            java.util.UUID
                .randomUUID()
                .toString()
        val env = EnvironmentBuilder.build(this) + ("ANDROCLAW_RUNTIME_TOKEN" to ownershipToken)
        val work = File(env.getValue("HOME"))
        prepareArchiveCompatibility(env, work)
        val shell = File(env.getValue("PREFIX"), "bin/sh").absolutePath
        val command =
            CommandRunner.findExecutable("openclaw", env)
                ?: error("OpenClaw executable is missing")
        val log = File(filesDir, "gateway.log")
        // Bounded diagnostic file; never forward raw Gateway output to notifications or the WebView.
        if (log.length() > MAX_LOG_BYTES) log.delete()
        child =
            ProcessBuilder(shell, "-c", "exec \"\$0\" \"\$@\"", command.absolutePath, "gateway", "--bind", "loopback")
                .directory(work)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.appendTo(log))
                .apply {
                    environment().clear()
                    environment().putAll(env)
                }.start()
        log.setReadable(false, false)
        log.setReadable(true, true)
        log.setWritable(false, false)
        log.setWritable(true, true)
    }

    private fun prepareArchiveCompatibility(env: Map<String, String>, home: File) {
        val node = CommandRunner.findExecutable("node", env) ?: error("The supported Node runtime is missing")
        val script = File(home, ".openclaw-android/patches/androclaw-archive-patch.mjs")
        val engine = File(filesDir, "usr/lib/node_modules/openclaw")
        val result = CommandRunner.runExecutable(
            node.absolutePath,
            listOf(script.absolutePath, engine.absolutePath),
            env,
            home,
            timeoutMs = ARCHIVE_COMPAT_TIMEOUT_MS,
        )
        check(ArchiveCompatibility.accepted(result.exitCode, result.stdout)) {
            "Runtime compatibility could not be verified. Repair the supported installation before starting."
        }
        val browser = CommandRunner.runExecutable(
            node.absolutePath,
            listOf(File(script.parentFile, "android-browser-oauth.mjs").absolutePath, engine.absolutePath),
            env,
            home,
            timeoutMs = ARCHIVE_COMPAT_TIMEOUT_MS,
        )
        check(ArchiveCompatibility.browserAccepted(browser.exitCode, browser.stdout)) {
            "Browser callback compatibility could not be verified. Repair the supported installation."
        }
    }

    private fun stopGateway() {
        val process = child ?: return
        // The process tree is captured before the parent exits. Only descendants of this JVM
        // may be signalled; other apps and terminal-launched Gateways are never stopped here.
        val scan = ProcScan()
        val entry = "ANDROCLAW_RUNTIME_TOKEN=$ownershipToken"
        val owned = scan.pids().filter { scan.environ(it)?.contains(entry) == true }
        owned.forEach { pid ->
            if (scan.environ(pid)?.contains(entry) == true) SafeSignal.send(pid, RunSignal.SIGTERM)
        }
        process.destroy()
        if (!process.waitFor(STOP_MS, TimeUnit.MILLISECONDS)) process.destroyForcibly()
        val deadline = SystemClock.elapsedRealtime() + STOP_MS
        var remaining = ownedPids(scan, entry)
        remaining.forEach { pid ->
            if (scan.environ(pid)?.contains(entry) == true) SafeSignal.send(pid, RunSignal.SIGKILL)
        }
        while (remaining.isNotEmpty() && SystemClock.elapsedRealtime() < deadline) {
            Thread.sleep(STOP_POLL_MS)
            remaining = ownedPids(scan, entry)
        }
        check(remaining.isEmpty() && !process.isAlive) { "Owned Gateway shutdown is incomplete" }
        child = null
    }

    private fun ownedPids(
        scan: ProcScan,
        entry: String,
    ): List<Int> = scan.pids().filter { scan.environ(it)?.contains(entry) == true }

    private fun probeHealth(): Boolean =
        runCatching {
            val connection = URL("http://127.0.0.1:18789/health").openConnection() as HttpURLConnection
            try {
                connection.connectTimeout = HEALTH_TIMEOUT_MS
                connection.readTimeout = HEALTH_TIMEOUT_MS
                connection.instanceFollowRedirects = false
                connection.responseCode == HTTP_OK &&
                    connection.inputStream.bufferedReader().use {
                        Gson().fromJson(it.readText(), Map::class.java)["ok"] == true
                    }
            } finally {
                connection.disconnect()
            }
        }.getOrDefault(false)

    private fun updateWakeLock() {
        val wanted = prefs.getBoolean(ENABLED, false) && prefs.getBoolean(WAKE_LOCK, false)
        if (!wanted) {
            wakeLock?.takeIf { it.isHeld }?.release()
            wakeLock = null
        } else if (wakeLock?.isHeld != true) {
            wakeLock =
                (getSystemService(POWER_SERVICE) as PowerManager)
                    .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:gateway")
                    .apply {
                        setReferenceCounted(false)
                        acquire()
                    }
        }
    }

    private fun publish() {
        snapshot = supervisor.state
        eventObserver.ready(snapshot.phase == "running")
        assistantNotifications.runtime(snapshot)
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, notification(snapshot.message))
    }

    private fun notification(message: String): Notification {
        val open =
            PendingIntent.getActivity(
                this,
                0,
                Intent(this, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE,
            )
        val pause =
            PendingIntent.getService(
                this,
                1,
                Intent(this, OpenClawService::class.java).setAction(ACTION_PAUSE),
                PendingIntent.FLAG_IMMUTABLE,
            )
        val builder =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification.Builder(this, CHANNEL_ID)
            } else {
                @Suppress("DEPRECATION")
                Notification.Builder(this)
            }
        return builder
            .setContentTitle("AndroClaw")
            .setContentText(message)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, "Pause", pause).build())
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        networkCallback?.let {
            runCatching {
                getSystemService(
                    ConnectivityManager::class.java,
                ).unregisterNetworkCallback(it)
            }
        }
        scope.cancel()
        eventObserver.close()
        snapshot = RuntimeSupervisor.State("stopping", "Stopping the local Gateway", supervisor.state.restarts)
        Thread {
            val stopped = runCatching { supervisor.enable(false) }
            snapshot =
                if (stopped.isSuccess) {
                    supervisor.state
                } else {
                    RuntimeSupervisor.State(
                        "error",
                        "Gateway shutdown could not be confirmed",
                        supervisor.state.restarts,
                    )
                }
        }.start()
        wakeLock?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val ARCHIVE_COMPAT_TIMEOUT_MS = 15_000L

        const val PREFS = "androclaw_runtime"
        const val ENABLED = "enabled"
        const val BOOT = "start_on_boot"
        const val WAKE_LOCK = "wake_lock"
        const val ACTION_START = "com.openclaw.android.runtime.START"
        const val ACTION_PAUSE = "com.openclaw.android.runtime.PAUSE"
        private const val NOTIFICATION_ID = 1
        private const val CHANNEL_ID = "androclaw_runtime"
        private const val POLL_MS = 5_000L
        private const val STOP_MS = 10_000L
        private const val STOP_POLL_MS = 50L
        private const val HEALTH_TIMEOUT_MS = 1_000
        private const val HTTP_OK = 200
        private const val MAX_LOG_BYTES = 1_048_576L

        @Volatile internal var snapshot = RuntimeSupervisor.State()
            private set

        fun request(
            context: Context,
            enabled: Boolean,
        ) {
            val intent =
                Intent(
                    context,
                    OpenClawService::class.java,
                ).setAction(if (enabled) ACTION_START else ACTION_PAUSE)
            if (Build.VERSION.SDK_INT >=
                Build.VERSION_CODES.O
            ) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }
    }
}
