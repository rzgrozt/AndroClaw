package com.openclaw.android

/**
 * Service-owned lifecycle policy. No Activity, terminal, network or clock is hidden here.
 * Seven explicit effects keep lifecycle policy deterministic and independently testable.
 */
@Suppress("LongParameterList")
internal class RuntimeSupervisor(
    private val ready: () -> Boolean,
    private val occupied: () -> Boolean,
    private val start: () -> Unit,
    private val stop: () -> Unit,
    private val alive: () -> Boolean,
    private val healthy: () -> Boolean,
    private val clock: () -> Long,
    private val maintenance: () -> Boolean = { false },
) {
    data class State(
        val phase: String = "paused",
        val message: String = "Assistant is paused",
        val restarts: Int = 0,
        val retryAtMs: Long? = null,
    )

    @Volatile var state = State()
        private set
    private var enabled = false
    private var owned = false
    private var startedAt = 0L
    private var healthySince: Long? = null
    private var failures = 0
    private var missedHealth = 0
    private var retryAt = 0L

    @Synchronized fun enable(value: Boolean) {
        enabled = value
        if (!value) {
            if (owned) stop()
            owned = false
            retryAt = 0
            healthySince = null
            state = State(restarts = state.restarts)
        }
    }

    @Synchronized fun tick() {
        if (maintenance()) {
            maintain()
            return
        }
        if (!enabled) {
            if (state.phase == "maintenance") state = State(restarts = state.restarts)
            return
        }
        val now = clock()
        val prepared =
            try {
                ready()
            } catch (_: Exception) {
                state = State("error", "Private state needs recovery before startup", state.restarts)
                return
            }
        if (!prepared) {
            state = State("waiting", "Complete runtime setup to start the assistant", state.restarts)
            return
        }
        if (owned) {
            updateOwned(now)
        } else {
            startWhenReady(now)
        }
    }

    private fun maintain() {
        try {
            if (owned) stop()
            owned = false
            healthySince = null
            state = State("maintenance", "Protecting your assistant data", state.restarts)
        } catch (_: Exception) {
            // Do not report safe quiescence until stopping the owned process tree is confirmed.
            state = State("error", "Gateway shutdown could not be confirmed", state.restarts)
        }
    }

    private fun updateOwned(now: Long) {
        if (!alive()) {
            failed(now, "Gateway stopped unexpectedly")
            return
        }
        if (healthy()) {
            missedHealth = 0
            if (healthySince == null) healthySince = now
            if (now - (healthySince ?: now) >= STABLE_MS) failures = 0
            state = State("running", "Gateway is responding", state.restarts)
        } else if (now - startedAt >= STARTUP_GRACE_MS) {
            missedHealth++
            if (missedHealth >= HEALTH_FAILURE_LIMIT) {
                stop()
                failed(now, "Gateway stopped responding")
            } else {
                state = State("connecting", "Checking Gateway health", state.restarts)
            }
        } else {
            state = State("connecting", "Starting the local Gateway", state.restarts)
        }
    }

    private fun startWhenReady(now: Long) {
        if (now < retryAt) {
            if (state.phase == "maintenance") {
                state = State("recovering", "Waiting to retry the local Gateway", state.restarts, retryAt)
            }
            return
        }
        // A listening socket belonging to another runtime must never be killed or duplicated.
        if (occupied()) {
            state =
                State(
                    "conflict",
                    "Port 18789 is in use. Stop the other Gateway before starting AndroClaw.",
                    state.restarts,
                )
            return
        }
        try {
            start()
            owned = true
            startedAt = now
            healthySince = null
            missedHealth = 0
            state = State("connecting", "Starting the local Gateway", state.restarts)
        } catch (_: Exception) {
            failed(now, "Gateway could not start. Check runtime diagnostics.")
        }
    }

    private fun failed(
        now: Long,
        message: String,
    ) {
        owned = false
        healthySince = null
        failures = (failures + 1).coerceAtMost(MAX_EXPONENT)
        val delay = (INITIAL_BACKOFF_MS shl (failures - 1)).coerceAtMost(MAX_BACKOFF_MS)
        retryAt = now + delay
        state = State("recovering", message, state.restarts + 1, retryAt)
    }

    companion object {
        const val STARTUP_GRACE_MS = 90_000L
        const val STABLE_MS = 30_000L
        const val HEALTH_FAILURE_LIMIT = 3
        const val MAX_BACKOFF_MS = 60_000L
        private const val INITIAL_BACKOFF_MS = 1_000L
        private const val MAX_EXPONENT = 7
    }
}
