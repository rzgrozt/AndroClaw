package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.IOException
import java.nio.file.Files

class RestoreTransactionTest {
    @TempDir lateinit var directory: File

    private class PowerLoss : Error()

    private fun current(home: File = directory): File = File(home, ".openclaw")

    private fun old(home: File = directory) {
        current(home).mkdirs()
        File(current(home), "openclaw.json").writeText("old configuration")
        File(current(home), "old-transcript.jsonl").writeText("old transcript")
    }

    private fun staged(transaction: RestoreTransaction) {
        val stage = transaction.stage()
        File(stage, "openclaw.json").writeText("new configuration")
        File(stage, "new-transcript.jsonl").writeText("new transcript")
    }

    @Test fun `discarding an unconfirmed stage retains current state and the committed safety copy`() {
        old()
        val transaction = RestoreTransaction(directory, {})
        staged(transaction)
        transaction.replace {}
        staged(transaction)
        transaction.discardStage()
        assertEquals("new configuration", File(current(), "openclaw.json").readText())
        assertEquals("old transcript", File(directory, ".androclaw-restore/previous/old-transcript.jsonl").readText())
        assertFalse(File(directory, ".androclaw-restore/incoming").exists())
    }

    @Test fun `discarding staging deletes dangling links without touching their missing targets`() {
        old()
        val transaction = RestoreTransaction(directory, {})
        val stage = transaction.stage()
        val link = File(stage, "dangling").toPath()
        Files.createSymbolicLink(link, File("missing-target").toPath())
        transaction.discardStage()
        assertFalse(Files.exists(link, java.nio.file.LinkOption.NOFOLLOW_LINKS))
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
    }

    @Test fun `successful replacement preserves a safety copy and syncs both rename parents`() {
        old()
        val synced = mutableListOf<String>()
        val transaction = RestoreTransaction(directory, { synced.add(it.name) })
        staged(transaction)
        transaction.replace { assertEquals("new configuration", File(it, "openclaw.json").readText()) }
        assertEquals("new configuration", File(current(), "openclaw.json").readText())
        assertEquals("old transcript", File(directory, ".androclaw-restore/previous/old-transcript.jsonl").readText())
        assertTrue(directory.name in synced && ".androclaw-restore" in synced)
        assertFalse(RestoreTransaction(directory, {}).recover())
        assertTrue(File(current(), "new-transcript.jsonl").isFile)
    }

    @Test fun `validation rejection restores the whole previous tree without overlay leftovers`() {
        old()
        val transaction = RestoreTransaction(directory, {})
        staged(transaction)
        assertThrows(IOException::class.java) { transaction.replace { throw IOException("validation failed") } }
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
        assertTrue(File(current(), "old-transcript.jsonl").isFile)
        assertFalse(File(current(), "new-transcript.jsonl").exists())
        assertFalse(transaction.recover())
    }

    @Suppress("ThrowsCount") // Deliberate abrupt process-death injection at each distinct boundary.
    @Test
    fun `interruption at every swap boundary rolls back until the commit marker is durable`() {
        for (point in listOf("before-old", "after-old", "after-new", "installed", "committed")) {
            val home = File(directory, point).apply { mkdir() }
            old(home)
            val transaction =
                RestoreTransaction(home, {}, { from, to ->
                    if (point == "before-old" && to.name == "previous") throw PowerLoss()
                    val moved = from.renameTo(to)
                    if (point == "after-old" && to.name == "previous") throw PowerLoss()
                    if (point == "after-new" && from.name == "incoming") throw PowerLoss()
                    if (to.name == "journal.json" &&
                        point in listOf("installed", "committed") &&
                        to.readText().contains("\"phase\":\"$point\"")
                    ) {
                        throw PowerLoss()
                    }
                    moved
                })
            staged(transaction)
            assertThrows(PowerLoss::class.java) { transaction.replace {} }
            val recovered = RestoreTransaction(home, {}).recover()
            assertEquals(point != "committed", recovered)
            val expected = if (point == "committed") "new configuration" else "old configuration"
            assertEquals(expected, File(current(home), "openclaw.json").readText(), point)
        }
    }

    @Test fun `interrupted rollback recognizes the old tree after it is moved back`() {
        old()
        val transaction =
            RestoreTransaction(directory, {}, { from, to ->
                val moved = from.renameTo(to)
                if (from.name == "previous") throw PowerLoss()
                moved
            })
        staged(transaction)
        assertThrows(PowerLoss::class.java) { transaction.replace { throw IOException("reject") } }
        assertTrue(RestoreTransaction(directory, {}).recover())
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
    }

    @Test fun `failed first rename leaves canonical state unchanged and remains recoverable`() {
        old()
        val transaction =
            RestoreTransaction(directory, {}, { from, to ->
                if (to.name == "previous") false else from.renameTo(to)
            })
        staged(transaction)
        assertThrows(IllegalStateException::class.java) { transaction.replace {} }
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
        assertFalse(transaction.recover())
    }

    @Test fun `an interrupted first import returns to an absent state directory`() {
        val transaction =
            RestoreTransaction(directory, {}, { from, to ->
                val moved = from.renameTo(to)
                if (from.name == "incoming") throw PowerLoss()
                moved
            })
        staged(transaction)
        assertThrows(PowerLoss::class.java) { transaction.replace {} }
        assertTrue(RestoreTransaction(directory, {}).recover())
        assertFalse(current().exists())
    }

    @Test fun `retiring an old safety copy never follows its workspace symlinks`() {
        old()
        val outside = File(directory, "outside").apply { mkdir() }
        File(outside, "keep.txt").writeText("keep this")
        Files.createSymbolicLink(File(current(), "workspace-link").toPath(), outside.toPath())
        val transaction = RestoreTransaction(directory, {})
        staged(transaction)
        transaction.replace {}
        staged(transaction)
        transaction.replace {}
        assertEquals("keep this", File(outside, "keep.txt").readText())
    }

    @Test fun `a staging alias or unsupported journal cannot redirect a restore`() {
        old()
        val outside = File(directory, "outside").apply { mkdir() }
        Files.createSymbolicLink(File(directory, ".androclaw-restore").toPath(), outside.toPath())
        assertThrows(IOException::class.java) { RestoreTransaction(directory, {}).stage() }
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
        File(directory, ".androclaw-restore").delete()
        val work = File(directory, ".androclaw-restore").apply { mkdir() }
        File(work, "journal.json").writeText("{\"version\":2,\"phase\":\"committed\",\"hadState\":true}")
        assertThrows(IllegalStateException::class.java) { RestoreTransaction(directory, {}).recover() }
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
        File(work, "journal.json").writeText("{\"version\":1,\"phase\":\"prepared\"}")
        assertThrows(IllegalStateException::class.java) { RestoreTransaction(directory, {}).recover() }
        assertEquals("old configuration", File(current(), "openclaw.json").readText())
    }
}
