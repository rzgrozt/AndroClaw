package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.IOException

class BackupProcessReaperTest {
    @TempDir lateinit var proc: File
    private val token = BackupProcessReaper.PREFIX + "fixture"
    private var clock = 0L

    private fun process(
        pid: Int,
        value: String,
    ) {
        File(proc, "$pid").mkdirs()
        File(proc, "$pid/environ").writeText("PATH=/fixture\u0000${ToolSignal.ENV_NAME}=$value\u0000")
    }

    @Test fun `startup removes only marked backup helpers and their inherited children`() {
        process(21, token)
        process(22, token)
        process(23, "another-managed-run")
        val signalled = mutableListOf<Int>()
        BackupProcessReaper(ProcScan(proc), { pid, signal ->
            assertEquals(RunSignal.SIGKILL, signal)
            signalled.add(pid)
            File(proc, "$pid").deleteRecursively()
        }, { clock }, { clock += it }).clean()
        assertEquals(setOf(21, 22), signalled.toSet())
        assertTrue(File(proc, "23").isDirectory)
    }

    @Test fun `a pid recycled after enumeration is rechecked before being signalled`() {
        process(21, token)
        process(22, token)
        val signalled = mutableListOf<Int>()
        BackupProcessReaper(ProcScan(proc), { pid, _ ->
            signalled.add(pid)
            File(proc, "$pid").deleteRecursively()
            process(if (pid == 21) 22 else 21, "recycled-unrelated-process")
        }, { clock }, { clock += it }).clean(token)
        assertEquals(1, signalled.size)
        assertEquals(1, proc.listFiles()!!.size)
    }

    @Test fun `a helper that survives signals prevents reporting safe cleanup`() {
        process(21, token)
        assertThrows(IOException::class.java) {
            BackupProcessReaper(ProcScan(proc), { _, _ -> }, { clock }, { clock += it }).clean(token)
        }
        assertTrue(File(proc, "21").isDirectory)
    }

    @Test fun `cancellation cannot interrupt cleanup but the worker interrupt is restored afterwards`() {
        process(21, token)
        Thread.currentThread().interrupt()
        try {
            BackupProcessReaper(ProcScan(proc), { pid, _ -> File(proc, "$pid").deleteRecursively() }, { clock }, {
                assertFalse(Thread.currentThread().isInterrupted)
                clock += it
            }).clean(token)
            assertTrue(Thread.currentThread().isInterrupted)
            assertFalse(File(proc, "21").exists())
        } finally {
            Thread.interrupted()
        }
    }
}
