package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.IOException

class BackupManifestTest {
    private val archiveRoot = "2026-11-29T00-00-00.000Z-openclaw-backup"
    private val source = "/data/user/0/example.app/files/home/.openclaw"

    private fun asset(
        kind: String,
        path: String,
    ): Map<String, String> =
        mapOf("kind" to kind, "sourcePath" to path, "archivePath" to "$archiveRoot/payload/posix$path")

    private fun manifest(assets: List<Map<String, String>> = listOf(asset("state", source))): JsonObject =
        Gson()
            .toJsonTree(
                mapOf(
                    "schemaVersion" to 1,
                    "archiveRoot" to archiveRoot,
                    "runtimeVersion" to "2026.10.2",
                    "createdAt" to "2026-11-29T00:00:00.000Z",
                    "assets" to assets,
                ),
            ).asJsonObject

    @Test fun `canonical state entries map to relative staging and required parents are harmless`() {
        val parsed = BackupManifest.parse(manifest())
        assertEquals(
            "agents/main/sessions/a.jsonl",
            parsed.targetFor("$archiveRoot/payload/posix$source/agents/main/sessions/a.jsonl", false),
        )
        assertEquals("", parsed.targetFor("$archiveRoot/payload/posix$source/", true))
        assertNull(parsed.targetFor("$archiveRoot/manifest.json", false))
        assertNull(parsed.targetFor("$archiveRoot/payload/posix/data/", true))
    }

    @Test fun `external workspaces move inside private state without retaining another device destination`() {
        val parsed =
            BackupManifest.parse(
                manifest(listOf(asset("state", source), asset("workspace", "/home/person/work"))),
            )
        val target = parsed.targetFor("$archiveRoot/payload/posix/home/person/work/SOUL.md", false)!!
        assertTrue(target.startsWith("restored-workspaces/"))
        assertTrue(target.endsWith("/SOUL.md"))
        assertTrue(!target.contains("person"))
    }

    @Test fun `nested workspaces preserve shared paths instead of creating duplicate memory trees`() {
        val parsed =
            BackupManifest.parse(
                manifest(
                    listOf(
                        asset("workspace", "$source/workspace"),
                        asset("state", source),
                        asset("workspace", "/home/shared"),
                        asset("workspace", "/home/shared/agent-two"),
                    ),
                ),
            )
        assertEquals(
            "workspace/SOUL.md",
            parsed.targetFor("$archiveRoot/payload/posix$source/workspace/SOUL.md", false),
        )
        val parent = parsed.assets.single { it.source == "/home/shared" }
        val child = parsed.assets.single { it.source == "/home/shared/agent-two" }
        assertEquals(parent.target + "/agent-two", child.target)
    }

    @Test fun `undeclared files and file entries masquerading as asset roots are rejected`() {
        val parsed = BackupManifest.parse(manifest())
        for (path in listOf("elsewhere/secret", "$archiveRoot/payload/other", "$archiveRoot/manifest.json/extra")) {
            assertThrows(IOException::class.java) { parsed.targetFor(path, false) }
        }
        assertThrows(IOException::class.java) { parsed.targetFor("$archiveRoot/payload/posix$source", false) }
    }

    @Test fun `traversal absolute paths aliases and control characters never become destinations`() {
        for (path in listOf("/absolute", "a/../b", "a/./b", "a//b", "a\\b", "a\u0000b", "../escape", "/")) {
            assertThrows(IOException::class.java) { BackupManifest.relativePath(path) }
        }
    }

    @Test fun `unsupported schema bad dates and absent runtime metadata are refused`() {
        for ((key, value) in listOf(
            "schemaVersion" to "2",
            "archiveRoot" to "../escape",
            "createdAt" to "2026-02-31T00:00:00Z",
            "runtimeVersion" to "unknown",
        )) {
            val data = manifest().apply { addProperty(key, value) }
            assertThrows(IOException::class.java) { BackupManifest.parse(data) }
        }
    }

    @Test fun `full state is required with no duplicate or dishonest asset mapping`() {
        for (assets in listOf(
            emptyList(),
            listOf(asset("workspace", "/home/work")),
            listOf(asset("state", source), asset("state", source)),
        )) {
            assertThrows(IOException::class.java) { BackupManifest.parse(manifest(assets)) }
        }
        val forged = asset("state", source) + ("archivePath" to "$archiveRoot/payload/posix/elsewhere")
        assertThrows(IOException::class.java) { BackupManifest.parse(manifest(listOf(forged))) }
        assertThrows(IOException::class.java) {
            BackupManifest.parse(manifest(listOf(asset("state", source), asset("workspace", "/data"))))
        }
    }
}
