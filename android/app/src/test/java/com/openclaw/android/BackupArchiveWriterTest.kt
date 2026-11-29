package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.IOException
import java.nio.file.Files

class BackupArchiveWriterTest {
    @TempDir lateinit var directory: File
    private val gson = Gson()
    private val writer =
        BackupArchiveWriter { file ->
            if (Files.isSymbolicLink(file.toPath())) Files.readSymbolicLink(file.toPath()).toString() else null
        }
    private val stager =
        BackupArchiveStager {
            target,
            file,
            ->
            Files.createSymbolicLink(file.toPath(), File(target).toPath())
        }

    private fun home(): File =
        File(directory, "home").apply {
            mkdir()
            File(this, ".openclaw").mkdir()
            File(this, ".openclaw/openclaw.json").writeText("{}")
        }

    private fun config(vararg pairs: Pair<String, Any>): JsonObject = gson.toJsonTree(mapOf(*pairs)).asJsonObject

    private fun put(
        home: File,
        relative: String,
        text: String = relative,
    ) {
        File(home, relative).apply {
            parentFile!!.mkdirs()
            writeText(text)
        }
    }

    @Test fun `encrypted canonical round trip preserves transcripts credentials SQLite sidecars and workspace links`() {
        val home = home()
        put(home, ".openclaw/agents/main/sessions/a.jsonl", "transcript")
        put(home, ".openclaw/credentials/provider.json", "private credential fixture")
        put(home, ".openclaw/state/openclaw.sqlite", "sqlite fixture")
        put(home, ".openclaw/state/openclaw.sqlite-wal", "committed wal fixture")
        put(home, "work/SOUL.md", "identity")
        Files.createSymbolicLink(File(home, "work/soul").toPath(), File("SOUL.md").toPath())
        val cfg = config("agents" to mapOf("defaults" to mapOf("workspace" to File(home, "work").path)))
        val archive = File(directory, "backup.tgz")
        val manifest = writer.create(BackupSnapshotPlan.create(home, cfg), "2026.10.2", archive)
        val encrypted = File(directory, "backup.androclaw")
        archive.inputStream().use { input ->
            encrypted.outputStream().use { BackupCipher.seal(input, it, "a good backup passphrase".toCharArray()) }
        }
        val authenticated = File(directory, "authenticated.tgz")
        encrypted.inputStream().use { input ->
            authenticated.outputStream().use { BackupCipher.open(input, it, "a good backup passphrase".toCharArray()) }
        }
        val stage = File(directory, "stage").apply { mkdir() }
        val result = stager.extract(authenticated, stage)
        assertEquals(manifest, result.manifest)
        assertEquals("transcript", File(stage, "agents/main/sessions/a.jsonl").readText())
        assertEquals("private credential fixture", File(stage, "credentials/provider.json").readText())
        assertEquals("committed wal fixture", File(stage, "state/openclaw.sqlite-wal").readText())
        val workspace = manifest.assets.single { it.kind == "workspace" }.target
        assertEquals("identity", File(stage, "$workspace/soul").readText())
    }

    @Test fun `snapshot reuses upstream regenerable exclusions without dropping persistent state`() {
        val home = home()
        for (name in listOf(
            "logs/a",
            "delivery-queue/a",
            "session-delivery-queue/a",
            "plugin-skills/a",
            "extensions/p/node_modules/a",
            "tmp/file.pid",
            "tmp/file.oa-tmp.1",
            "tmp/file.sock",
        )) {
            put(home, ".openclaw/$name")
        }
        put(home, ".openclaw/extensions/p/package.json")
        put(home, ".openclaw/workspace/logs/research.md")
        val archive = File(directory, "backup.tgz")
        writer.create(BackupSnapshotPlan.create(home, JsonObject()), "2026.10.2", archive)
        val stage = File(directory, "stage").apply { mkdir() }
        stager.extract(archive, stage)
        assertFalse(File(stage, "logs").exists())
        assertFalse(File(stage, "plugin-skills").exists())
        assertFalse(File(stage, "extensions/p/node_modules").exists())
        assertTrue(File(stage, "extensions/p/package.json").isFile)
        assertTrue(File(stage, "workspace/logs/research.md").isFile)
    }

    @Test fun `all declared agent workspaces are included and nested sources are not duplicated`() {
        val home = home()
        File(home, "work/nested").mkdirs()
        File(home, "other").mkdir()
        val cfg =
            config(
                "agents" to
                    mapOf(
                        "defaults" to mapOf("workspace" to File(home, "work").path),
                        "entries" to
                            mapOf(
                                "a" to mapOf("workspace" to File(home, "work/nested").path),
                                "b" to mapOf("workspace" to File(home, "other").path),
                            ),
                    ),
            )
        val plan = BackupSnapshotPlan.create(home, cfg)
        assertEquals(3, plan.assets.size)
        assertEquals(setOf(".openclaw", "work", "other"), plan.assets.map { it.directory.name }.toSet())
    }

    @Test fun `database snapshots replace only their canonical bytes and omit only matching sidecars`() {
        val home = home()
        put(home, ".openclaw/state/openclaw.sqlite", "source database")
        put(home, ".openclaw/state/openclaw.sqlite-wal", "committed pages")
        put(home, ".openclaw/state/openclaw.sqlite-shm", "shared memory")
        put(home, ".openclaw/state/other.sqlite-wal", "unrelated sidecar")
        put(home, ".openclaw/agents/main/sessions/a.jsonl", "original transcript")
        val snapshot = File(directory, "snapshot.sqlite").apply { writeText("consistent database") }
        val source = File(home, ".openclaw/state/openclaw.sqlite")
        val exporter = BackupArchiveWriter({ null }, mapOf(source.path to snapshot))
        val archive = File(directory, "snapshot.tgz")
        exporter.create(BackupSnapshotPlan.create(home, JsonObject()), "2026.10.2", archive)
        val stage = File(directory, "stage").apply { mkdir() }
        stager.extract(archive, stage)
        assertEquals("consistent database", File(stage, "state/openclaw.sqlite").readText())
        assertFalse(File(stage, "state/openclaw.sqlite-wal").exists())
        assertFalse(File(stage, "state/openclaw.sqlite-shm").exists())
        assertEquals("unrelated sidecar", File(stage, "state/other.sqlite-wal").readText())
        assertEquals("original transcript", File(stage, "agents/main/sessions/a.jsonl").readText())
        assertEquals("source database", source.readText())
    }

    @Test fun `unarchived agent or session storage and workspace parents are refused`() {
        val home = home()
        val cases =
            listOf(
                config("agents" to mapOf("list" to listOf(mapOf("agentDir" to File(home, "outside-agent").path)))),
                config("session" to mapOf("store" to File(home, "outside/session.json").path)),
                config("agents" to mapOf("defaults" to mapOf("workspace" to home.path))),
                config("agents" to mapOf("defaults" to mapOf("workspace" to "/sdcard/work"))),
            )
        for (cfg in cases) assertThrows(IOException::class.java) { BackupSnapshotPlan.create(home, cfg) }
    }

    @Test fun `unsafe output paths and external config includes are refused before source data changes`() {
        val home = home()
        val configFile = File(home, ".openclaw/openclaw.json")
        assertThrows(IOException::class.java) {
            writer.create(BackupSnapshotPlan.create(home, JsonObject()), "2026.10.2", configFile)
        }
        assertEquals("{}", configFile.readText())
        assertThrows(IOException::class.java) {
            BackupSnapshotPlan.create(home, gson.fromJson("{\"\$include\":\"outside.json\"}", JsonObject::class.java))
        }
        val output = java.io.ByteArrayOutputStream()
        BackupSizeOutputStream(output, 10).use { bounded ->
            bounded.write(ByteArray(8))
            assertThrows(IOException::class.java) { bounded.write(ByteArray(3)) }
            assertEquals(8, output.size())
        }
    }

    @Test fun `escaping cyclic absolute and undeclared links never yield a successful export`() {
        val home = home()
        val link = File(home, ".openclaw/link").toPath()
        for (target in listOf("/etc/passwd", "../../outside", "link")) {
            Files.createSymbolicLink(link, File(target).toPath())
            assertThrows(IOException::class.java) {
                writer.create(
                    BackupSnapshotPlan.create(home, JsonObject()),
                    "2026.10.2",
                    File(directory, "backup-${target.hashCode()}.tgz"),
                )
            }
            Files.delete(link)
        }
    }
}
