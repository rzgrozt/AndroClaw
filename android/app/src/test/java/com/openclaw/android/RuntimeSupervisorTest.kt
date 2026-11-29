package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

internal class RuntimeSupervisorTest {
    private var now = 0L
    private var installed = true
    private var recoveryFails = false
    private var port = false
    private var live = false
    private var health = false
    private var starts = 0
    private var stops = 0
    private var maintenance = false
    private var stopFails = false
    private val supervisor =
        RuntimeSupervisor(
            ready = {
                check(!recoveryFails)
                installed
            },
            occupied = { port },
            start = {
                starts++
                live = true
            },
            stop = {
                stops++
                check(!stopFails)
                live = false
            },
            alive = { live },
            healthy = { health },
            clock = { now },
            maintenance = { maintenance },
        )

    @Test fun `state recovery failure prevents startup and is retried on a later tick`() {
        supervisor.enable(true)
        recoveryFails = true
        supervisor.tick()
        assertEquals("error", supervisor.state.phase)
        assertEquals(0, starts)
        recoveryFails = false
        supervisor.tick()
        assertEquals(1, starts)
    }

    @Test fun `maintenance stops owned host and resumes the previous enabled preference`() {
        supervisor.enable(true)
        supervisor.tick()
        maintenance = true
        repeat(3) { supervisor.tick() }
        assertEquals("maintenance", supervisor.state.phase)
        assertEquals(1, stops)
        assertEquals(1, starts)
        maintenance = false
        supervisor.tick()
        assertEquals(2, starts)
    }

    @Test fun `maintenance respects a paused preference and never stops another host`() {
        port = true
        maintenance = true
        supervisor.tick()
        assertEquals("maintenance", supervisor.state.phase)
        assertEquals(0, stops)
        maintenance = false
        supervisor.tick()
        assertEquals(0, starts)
        assertEquals("paused", supervisor.state.phase)
    }

    @Test fun `ending maintenance during backoff reports recovery rather than a stale data operation`() {
        supervisor.enable(true)
        supervisor.tick()
        live = false
        supervisor.tick()
        maintenance = true
        supervisor.tick()
        maintenance = false
        supervisor.tick()
        assertEquals("recovering", supervisor.state.phase)
        assertEquals(1_000L, supervisor.state.retryAtMs)
        assertEquals(1, starts)
        now = 1_000L
        supervisor.tick()
        assertEquals(2, starts)
    }

    @Test fun `failed maintenance shutdown never reports safe state and can retry`() {
        supervisor.enable(true)
        supervisor.tick()
        maintenance = true
        stopFails = true
        supervisor.tick()
        assertEquals("error", supervisor.state.phase)
        stopFails = false
        supervisor.tick()
        assertEquals("maintenance", supervisor.state.phase)
        assertEquals(2, stops)
    }

    @Test fun `requires explicit enable and installed runtime`() {
        supervisor.tick()
        assertEquals(0, starts)
        installed = false
        supervisor.enable(true)
        supervisor.tick()
        assertEquals("waiting", supervisor.state.phase)
        installed = true
        supervisor.tick()
        assertEquals(1, starts)
        assertEquals("connecting", supervisor.state.phase)
    }

    @Test fun `service presence and live process do not imply health`() {
        supervisor.enable(true)
        supervisor.tick()
        supervisor.tick()
        assertEquals("connecting", supervisor.state.phase)
        health = true
        supervisor.tick()
        assertEquals("running", supervisor.state.phase)
    }

    @Test fun `never duplicates or stops an occupied runtime`() {
        port = true
        supervisor.enable(true)
        repeat(4) { supervisor.tick() }
        supervisor.enable(false)
        assertEquals(0, starts)
        assertEquals(0, stops)
    }

    @Test fun `crash recovery backs off exponentially and caps delay`() {
        supervisor.enable(true)
        supervisor.tick()
        repeat(10) { attempt ->
            live = false
            supervisor.tick()
            val delay = (1_000L shl attempt).coerceAtMost(60_000L)
            assertEquals(now + delay, supervisor.state.retryAtMs)
            supervisor.tick()
            assertEquals(attempt + 1, starts)
            now += delay
            supervisor.tick()
            assertEquals(attempt + 2, starts)
        }
    }

    @Test fun `stalled startup gets a grace period then three health failures`() {
        supervisor.enable(true)
        supervisor.tick()
        now = RuntimeSupervisor.STARTUP_GRACE_MS - 1
        repeat(10) { supervisor.tick() }
        assertEquals(0, stops)
        now++
        repeat(2) { supervisor.tick() }
        assertEquals(0, stops)
        supervisor.tick()
        assertEquals(1, stops)
        assertEquals("recovering", supervisor.state.phase)
    }

    @Test fun `pause cancels recovery and stops only owned process`() {
        supervisor.enable(true)
        supervisor.tick()
        supervisor.enable(false)
        repeat(5) {
            now += 60_000
            supervisor.tick()
        }
        assertEquals(1, starts)
        assertEquals(1, stops)
        assertEquals("paused", supervisor.state.phase)
    }

    @Test fun `short healthy intervals do not reset crash loop backoff`() {
        supervisor.enable(true)
        supervisor.tick()
        health = true
        supervisor.tick()
        live = false
        supervisor.tick()
        now = 1_000
        supervisor.tick()
        supervisor.tick()
        live = false
        supervisor.tick()
        assertEquals(3_000L, supervisor.state.retryAtMs)
        now = 3_000
        supervisor.tick()
        supervisor.tick()
        now += RuntimeSupervisor.STABLE_MS
        supervisor.tick()
        live = false
        supervisor.tick()
        assertEquals(now + 1_000L, supervisor.state.retryAtMs)
    }
}
