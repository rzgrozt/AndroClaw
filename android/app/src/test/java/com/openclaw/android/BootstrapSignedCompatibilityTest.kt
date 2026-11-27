package com.openclaw.android

import android.content.Context
import android.content.res.AssetManager
import io.mockk.every
import io.mockk.mockk
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.junit.jupiter.api.io.TempDir
import java.io.File
import java.io.IOException

class BootstrapSignedCompatibilityTest {
    @TempDir lateinit var directory: File

    @Test
    fun `retry replaces both stale adapters from the signed APK before refreshing setup`() {
        val manager = manager()
        val root = File(directory, "home/.openclaw-android")
        for (location in listOf("lib", "patches")) {
            File(root, "$location/glibc-compat.js").apply {
                parentFile.mkdirs()
                writeText("stale child adapter")
            }
        }
        manager.refreshPostSetupScript()
        assertEquals("signed adapter", File(root, "lib/glibc-compat.js").readText())
        assertEquals("signed adapter", File(root, "patches/glibc-compat.js").readText())
        assertEquals("#!/bin/sh\nsigned setup", manager.postSetupScript.readText())
    }

    @Test
    fun `missing signed adapter fails retry and preserves the existing runtime helper`() {
        val manager = manager(failAdapter = true)
        val previous = File(directory, "home/.openclaw-android/lib/glibc-compat.js")
        previous.parentFile.mkdirs()
        previous.writeText("existing adapter")
        assertThrows<IOException> { manager.refreshPostSetupScript() }
        assertEquals("existing adapter", previous.readText())
    }

    private fun manager(failAdapter: Boolean = false): BootstrapManager {
        val assets = mockk<AssetManager>()
        every { assets.open("post-setup.sh") } answers { "#!/bin/sh\nsigned setup".byteInputStream() }
        every { assets.open("glibc-compat.js") } answers {
            if (failAdapter) throw IOException("fixture read failure")
            "signed adapter".byteInputStream()
        }
        val context = mockk<Context>()
        every { context.filesDir } returns directory
        every { context.assets } returns assets
        return BootstrapManager(context)
    }
}
