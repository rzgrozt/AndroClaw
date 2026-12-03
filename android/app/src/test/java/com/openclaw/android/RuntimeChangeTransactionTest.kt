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
import java.nio.file.LinkOption
import java.nio.file.NoSuchFileException

/** State-machine fixtures, not power-loss durability or Android runtime acceptance. */
class RuntimeChangeTransactionTest {
    @TempDir lateinit var directory: File
    private val from = RuntimeChangeTransaction.Versions("2026.10.2", "24.21.0")
    private val to = RuntimeChangeTransaction.Versions("2026.11.10", "24.21.0")
    private class ProcessLoss : Error()
    private val targets =
        linkedMapOf(
            "engine" to "usr/lib/node_modules/openclaw",
            "node" to "home/.openclaw-android/node",
            "state" to "home/.openclaw",
        )

    private fun transaction(
        root: File,
        mover: (File, File) -> Boolean = File::renameTo,
        checkpoint: (File) -> Unit = {},
        persist: (File) -> Unit = {},
    ): RuntimeChangeTransaction =
        RuntimeChangeTransaction(root, checkpoint, persist, { file ->
            try {
                check(Files.isDirectory(file.toPath(), LinkOption.NOFOLLOW_LINKS)) {
                    if (!Files.exists(file.toPath(), LinkOption.NOFOLLOW_LINKS)) throw NoSuchFileException(file.path)
                    "Unexpected non-directory root"
                }
                "${Files.getAttribute(file.toPath(), "unix:dev")}:${Files.getAttribute(file.toPath(), "unix:ino")}"
            } catch (_: NoSuchFileException) {
                null
            }
        }, mover)

    private fun fixture(name: String): File {
        val root = File(directory, name).apply { mkdir() }.canonicalFile
        for (relative in targets.values) {
            File(root, relative).apply { mkdirs(); File(this, "value").writeText("old") }
        }
        val incoming = transaction(root).stage()
        for (key in targets.keys) File(incoming, key).apply { mkdir(); File(this, "value").writeText("new") }
        return root
    }

    private fun assertLive(root: File, value: String) {
        targets.values.forEach { assertEquals(value, File(root, "$it/value").readText()) }
    }

    private fun work(root: File, path: String): File = File(root, "${RuntimeChangeTransaction.DIRECTORY}/$path")

    private fun mover(crashAt: Int): (File, File) -> Boolean {
        var moves = 0
        return { source, target ->
            val moved = source.renameTo(target)
            if (moved && source.name != "journal.tmp" && ++moves == crashAt) throw ProcessLoss()
            moved
        }
    }

    @Test fun `commit validates a matching three-tree candidate and retains the previous pair`() {
        val root = fixture("commit")
        transaction(root).commit(from, to) { assertLive(root, "new") }
        assertLive(root, "new")
        for (key in targets.keys) assertEquals("old", work(root, "previous/$key/value").readText())
        assertFalse(transaction(root).recover())
    }

    @Test fun `validator rejection restores all original roots and preserves refused candidate data`() {
        val root = fixture("reject")
        assertThrows(IOException::class.java) {
            transaction(root).commit(from, to) { throw IOException("candidate rejected") }
        }
        assertLive(root, "old")
        for (key in targets.keys) assertEquals("new", work(root, "rejected/$key/value").readText())
        assertFalse(transaction(root).recover())
    }

    @Test fun `every interrupted forward root move restores the complete original pair idempotently`() {
        for (boundary in 1..6) {
            val root = fixture("forward-$boundary")
            assertThrows(ProcessLoss::class.java) { transaction(root, mover(boundary)).commit(from, to) {} }
            assertTrue(transaction(root).recover())
            assertLive(root, "old")
            assertFalse(transaction(root).recover())
        }
    }

    @Test fun `every interrupted rollback root move can resume without confusing restored originals with candidates`() {
        for (boundary in 1..6) {
            val root = fixture("rollback-$boundary")
            assertThrows(ProcessLoss::class.java) { transaction(root, mover(6)).commit(from, to) {} }
            assertThrows(ProcessLoss::class.java) { transaction(root, mover(boundary)).recover() }
            assertTrue(transaction(root).recover())
            assertLive(root, "old")
            assertFalse(transaction(root).recover())
        }
    }

    @Test fun `journal boundaries distinguish uncommitted replacement from a committed matching pair`() {
        for (phase in listOf("prepared", "installed", "committed")) {
            val root = fixture("journal-$phase")
            var crashed = false
            val operation = transaction(root, checkpoint = {
                val journal = work(root, "journal.json")
                if (!crashed && journal.isFile && journal.readText().contains("\"phase\":\"$phase\"")) {
                    crashed = true
                    throw ProcessLoss()
                }
            })
            assertThrows(ProcessLoss::class.java) { operation.commit(from, to) {} }
            assertEquals(phase != "committed", transaction(root).recover())
            assertLive(root, if (phase == "committed") "new" else "old")
            assertFalse(transaction(root).recover())
        }
    }

    @Test fun `failed install rename rolls back already moved roots`() {
        val root = fixture("rename-failure")
        val failing: (File, File) -> Boolean = { source, target ->
            if (source == work(root, "incoming/node")) false else source.renameTo(target)
        }
        assertThrows(IllegalStateException::class.java) { transaction(root, failing).commit(from, to) {} }
        assertLive(root, "old")
    }

    @Test fun `unverified previous directory identity refuses recovery before touching any other root`() {
        val root = fixture("identity")
        assertThrows(ProcessLoss::class.java) { transaction(root, mover(1)).commit(from, to) {} }
        val original = work(root, "previous/engine")
        assertTrue(original.renameTo(File(directory, "preserved-original")))
        original.mkdir()
        File(original, "value").writeText("substituted")
        assertThrows(IllegalStateException::class.java) { transaction(root).recover() }
        assertEquals("old", File(root, "home/.openclaw/value").readText())
        assertEquals("old", File(root, "home/.openclaw-android/node/value").readText())
        assertEquals("old", File(directory, "preserved-original/value").readText())
        assertEquals("substituted", File(original, "value").readText())
    }

    @Test fun `explicit rollback after a later state import preserves that latest state while restoring the previous pair`() {
        val root = fixture("later-import")
        transaction(root).commit(from, to) {}
        val state = File(root, targets.getValue("state"))
        assertTrue(state.renameTo(File(root, "retired-import-state")))
        state.mkdir()
        File(state, "value").writeText("later-import")
        assertFalse(transaction(root).recover())
        transaction(root).rollbackCommitted()
        assertLive(root, "old")
        assertEquals("later-import", work(root, "rejected/state/value").readText())
        assertFalse(transaction(root).recover())
    }

    @Test fun `preparation does not retire the previous committed safety copy and never follows staging links`() {
        val root = fixture("prepare-again")
        transaction(root).commit(from, to) {}
        val incoming = transaction(root).stage()
        val outside = File(directory, "outside").apply { mkdir(); File(this, "keep").writeText("keep") }
        Files.createSymbolicLink(File(incoming, "link").toPath(), outside.toPath())
        transaction(root).stage()
        assertEquals("keep", File(outside, "keep").readText())
        for (key in targets.keys) assertEquals("old", work(root, "previous/$key/value").readText())
        assertLive(root, "new")
    }

    @Test fun `discarding an unconfirmed stage removes plaintext but preserves live roots and matching rollback`() {
        val root = fixture("discard-stage")
        transaction(root).commit(from, to) {}
        assertEquals(from, transaction(root).previousVersions())
        transaction(root).stage()
        work(root, "snapshot.tgz").writeText("private snapshot")
        work(root, "migration-home").mkdir()
        work(root, "migration-home/token").writeText("private validation token")
        transaction(root).discardStage()
        assertFalse(work(root, "incoming").exists())
        assertFalse(work(root, "snapshot.tgz").exists())
        assertFalse(work(root, "migration-home").exists())
        assertEquals(from, transaction(root).previousVersions())
        assertLive(root, "new")
        transaction(root).rollbackCommitted()
        assertLive(root, "old")
        assertEquals(null, transaction(root).previousVersions())
    }

    @Test fun `a root replaced while persisting the candidate is rejected before live replacement`() {
        val root = fixture("changed-candidate")
        val candidate = work(root, "incoming/state")
        var replaced = false
        val operation = transaction(root, persist = { file ->
            if (file == candidate && !replaced) {
                replaced = true
                assertTrue(candidate.renameTo(work(root, "incoming/original-state")))
                candidate.mkdir()
                File(candidate, "value").writeText("unexpected")
            }
        })
        assertThrows(IllegalStateException::class.java) { operation.commit(from, to) {} }
        assertLive(root, "old")
        assertFalse(transaction(root).recover())
    }

    @Test fun `private custom workspaces participate in every forward interruption boundary`() {
        for (boundary in 1..8) {
            val root = fixture("workspace-$boundary")
            val workspace = File(root, "home/custom-workspace").apply { mkdir(); File(this, "value").writeText("old-workspace") }
            work(root, "incoming/workspace0").apply { mkdir(); File(this, "value").writeText("new-workspace") }
            assertThrows(ProcessLoss::class.java) {
                transaction(root, mover(boundary)).commit(from, to, listOf("custom-workspace")) {}
            }
            assertTrue(transaction(root).recover())
            assertLive(root, "old")
            assertEquals("old-workspace", File(workspace, "value").readText())
        }
    }

    @Test fun `workspace journal paths cannot escape private home overlap or replace runtime storage`() {
        val root = fixture("workspace-paths")
        for (paths in listOf(listOf("../outside"), listOf(".openclaw"), listOf(".openclaw-android/node"), listOf("work", "work/nested"), listOf("/absolute"))) {
            assertThrows(IllegalStateException::class.java) { transaction(root).commit(from, to, paths) {} }
            assertLive(root, "old")
        }
    }

    @Test fun `malformed journal and symbolic link candidate roots never become accepted recovery evidence`() {
        val root = fixture("malformed")
        work(root, "journal.json").writeText("{\"version\":99}")
        assertThrows(IllegalStateException::class.java) { transaction(root).recover() }
        assertLive(root, "old")
        work(root, "journal.json").delete()
        val engine = work(root, "incoming/engine")
        engine.deleteRecursively()
        Files.createSymbolicLink(engine.toPath(), File(root, targets.getValue("engine")).toPath())
        assertThrows(IllegalStateException::class.java) { transaction(root).commit(from, to) {} }
        assertLive(root, "old")
    }
}
