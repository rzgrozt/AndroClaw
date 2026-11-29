package com.openclaw.android

import com.google.gson.Gson
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.archivers.tar.TarConstants
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.util.zip.GZIPOutputStream

class BackupArchiveStagerTest {
    @TempDir lateinit var directory: File
    private val root = "backup"
    private val source = "/home/old/.openclaw"
    private val prefix = "$root/payload/posix$source"
    private val stager =
        BackupArchiveStager {
            target,
            file,
            ->
            Files.createSymbolicLink(file.toPath(), File(target).toPath())
        }

    private data class Entry(
        val name: String,
        val text: String = "",
        val type: Byte = TarConstants.LF_NORMAL,
        val link: String = "",
        val mode: Int = 384,
    )

    private fun archive(
        entries: List<Entry>,
        workspace: String? = null,
        config: Boolean = true,
    ): File {
        val assets = mutableListOf(mapOf("kind" to "state", "sourcePath" to source, "archivePath" to prefix))
        if (workspace != null) {
            assets.add(
                mapOf(
                    "kind" to "workspace",
                    "sourcePath" to workspace,
                    "archivePath" to "$root/payload/posix$workspace",
                ),
            )
        }
        val manifest =
            Gson().toJson(
                mapOf(
                    "schemaVersion" to 1,
                    "archiveRoot" to root,
                    "createdAt" to "2026-11-29T00:00:00Z",
                    "runtimeVersion" to "2026.10.2",
                    "assets" to assets,
                ),
            )
        val all =
            entries + listOfNotNull(if (config) Entry("$prefix/openclaw.json", "{}") else null) +
                Entry("$root/manifest.json", manifest)
        return File.createTempFile("archive", ".tgz", directory).also { file ->
            TarArchiveOutputStream(GZIPOutputStream(file.outputStream())).use { tar ->
                tar.setLongFileMode(TarArchiveOutputStream.LONGFILE_POSIX)
                for (entry in all) {
                    val bytes = entry.text.toByteArray()
                    tar.putArchiveEntry(
                        TarArchiveEntry(entry.name, entry.type).apply {
                            size = bytes.size.toLong()
                            linkName = entry.link
                            mode = entry.mode
                        },
                    )
                    tar.write(bytes)
                    tar.closeArchiveEntry()
                }
            }
        }
    }

    private fun stage(): File = File(directory, "stage-${System.nanoTime()}").apply { mkdir() }

    @Test fun `extracts canonical transcripts and executable workspace files with private permissions`() {
        val stage = stage()
        val result =
            stager.extract(
                archive(
                    listOf(
                        Entry("$prefix/agents/main/sessions/a.jsonl", "private transcript"),
                        Entry("$prefix/workspace/tool.sh", "echo test", mode = 493),
                    ),
                ),
                stage,
            )
        assertEquals(3, result.files)
        assertEquals("private transcript", File(stage, "agents/main/sessions/a.jsonl").readText())
        assertTrue(File(stage, "workspace/tool.sh").canExecute())
        assertFalse(File(stage, "openclaw.json").canExecute())
        val permissions = Files.getPosixFilePermissions(File(stage, "workspace/tool.sh").toPath())
        assertTrue(permissions.none { it.name.startsWith("GROUP_") || it.name.startsWith("OTHERS_") })
    }

    @Test fun `external workspaces and their relative links move into one private tree`() {
        val archive =
            archive(
                listOf(
                    Entry("$root/payload/posix/home/old/work/SOUL.md", "identity"),
                    Entry("$prefix/soul", type = TarConstants.LF_SYMLINK, link = "../work/SOUL.md"),
                ),
                workspace = "/home/old/work",
            )
        val stage = stage()
        val result = stager.extract(archive, stage)
        val workspace =
            result.manifest.assets
                .single { it.kind == "workspace" }
                .target
        assertEquals("identity", File(stage, "$workspace/SOUL.md").readText())
        assertEquals("identity", File(stage, "soul").readText())
        assertTrue(Files.isSymbolicLink(File(stage, "soul").toPath()))
    }

    @Test fun `forward and chained hard links become independent files on filesystems without hard links`() {
        val stage = stage()
        stager.extract(
            archive(
                listOf(
                    Entry("$prefix/a", type = TarConstants.LF_LINK, link = "$prefix/b"),
                    Entry("$prefix/b", type = TarConstants.LF_LINK, link = "$prefix/c"),
                    Entry("$prefix/c", "original"),
                ),
            ),
            stage,
        )
        assertEquals("original", File(stage, "a").readText())
        File(stage, "c").writeText("changed")
        assertEquals("original", File(stage, "b").readText())
    }

    @Test fun `links to their containing directory use a valid dot target after relocation`() {
        val stage = stage()
        stager.extract(
            archive(
                listOf(
                    Entry("$prefix/workspace/SOUL.md", "identity"),
                    Entry("$prefix/workspace/self", type = TarConstants.LF_SYMLINK, link = "."),
                    Entry("$prefix/back", type = TarConstants.LF_SYMLINK, link = "."),
                ),
            ),
            stage,
        )
        assertEquals(".", Files.readSymbolicLink(File(stage, "workspace/self").toPath()).toString())
        assertEquals("identity", File(stage, "workspace/self/SOUL.md").readText())
        assertEquals("{}", File(stage, "back/openclaw.json").readText())
    }

    @Test fun `symlink chains and dangling links within declared assets remain confined`() {
        val stage = stage()
        stager.extract(
            archive(
                listOf(
                    Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "b"),
                    Entry("$prefix/b", type = TarConstants.LF_SYMLINK, link = "workspace/missing"),
                ),
            ),
            stage,
        )
        assertTrue(Files.isSymbolicLink(File(stage, "a").toPath()))
        assertFalse(File(stage, "a").exists())
    }

    @Test fun `duplicate files and parent aliases cannot overwrite staged data`() {
        val conflicts =
            listOf(
                listOf(Entry("$prefix/a", "first"), Entry("$prefix/a", "second")),
                listOf(Entry("$prefix/a/b", "first"), Entry("$prefix/a", "second")),
                listOf(
                    Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "workspace"),
                    Entry("$prefix/a/b", "bad"),
                ),
                listOf(
                    Entry("$prefix/a/b", "first"),
                    Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "workspace"),
                ),
            )
        for (entries in conflicts) assertThrows(IOException::class.java) { stager.extract(archive(entries), stage()) }
    }

    @Test fun `unsafe links and cycles are refused without touching anything outside staging`() {
        val unsafe =
            listOf(
                listOf(Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "/etc/passwd")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "../../outside")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "workspace/../secret")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_SYMLINK, link = "a")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_LINK, link = "$prefix/b")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_LINK, link = "$prefix/a")),
                listOf(Entry("$prefix/a", type = TarConstants.LF_LINK, link = "$root/manifest.json")),
            )
        val outside = File(directory, "outside").apply { writeText("untouched") }
        for (entries in unsafe) assertThrows(IOException::class.java) { stager.extract(archive(entries), stage()) }
        assertEquals("untouched", outside.readText())
    }

    @Test fun `empty or aliased staging and missing engine configuration are rejected`() {
        val occupied = stage().apply { File(this, "existing").writeText("keep") }
        assertThrows(IOException::class.java) { stager.extract(archive(emptyList()), occupied) }
        assertEquals("keep", File(occupied, "existing").readText())
        val alias = File(directory, "alias")
        Files.createSymbolicLink(alias.toPath(), stage().toPath())
        assertThrows(IOException::class.java) { stager.extract(archive(emptyList()), alias) }
        assertThrows(IOException::class.java) { stager.extract(archive(emptyList(), config = false), stage()) }
    }
}
