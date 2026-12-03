package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.nio.file.Files

class AppUpdatesTest {
    @TempDir lateinit var directory: File

    @Test fun `package metadata accepts realistic engine manifest sizes without accepting unbounded input`() {
        val file = File(directory, "package.json")
        file.writeText("""{"version":"2026.10.2","exportsPadding":"${"x".repeat(200_000)}"}""")
        assertEquals("2026.10.2", AppUpdates.packageVersion(file))
        file.writeText("""{"version":"2026.10.2","exportsPadding":"${"x".repeat(1_048_576)}"}""")
        assertNull(AppUpdates.packageVersion(file))
    }

    @Test fun `unreadable malformed aliased and non-version package metadata is never reported as installed`() {
        val file = File(directory, "package.json")
        assertNull(AppUpdates.packageVersion(file))
        for (content in listOf("not json", "{}", """{"version":"not-a-version"}""", """{"version":"2026.10.2-${"x".repeat(100)}"}""")) {
            file.writeText(content)
            assertNull(AppUpdates.packageVersion(file))
        }
        file.writeText("""{"version":"2026.10.2"}""")
        val alias = File(directory, "alias.json")
        Files.createSymbolicLink(alias.toPath(), file.toPath())
        assertNull(AppUpdates.packageVersion(alias))
    }
}
