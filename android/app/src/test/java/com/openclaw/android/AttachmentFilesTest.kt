package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import javax.xml.parsers.DocumentBuilderFactory

class AttachmentFilesTest {
    @Test
    fun `accepts granted document URIs and refuses private file paths and forged own-provider URIs`() {
        val own = "com.androclaw.android.debug.attachments"
        assertTrue(AttachmentFiles.acceptsSource("content", "com.android.providers.media.documents", own))
        assertFalse(AttachmentFiles.acceptsSource("file", null, own))
        assertFalse(AttachmentFiles.acceptsSource("https", "example.com", own))
        assertFalse(AttachmentFiles.acceptsSource("content", own, own))
        assertFalse(AttachmentFiles.acceptsSource("content", "", own))
    }

    @Test
    fun `stream limit is enforced even when the provider hides the actual size`() {
        val output = ByteArrayOutputStream()
        assertThrows<IOException> {
            AttachmentFiles.copyBounded(ByteArrayInputStream(ByteArray(10)), output, maximum = 9)
        }
        assertTrue(output.size() <= 9)
        val exact = ByteArrayOutputStream()
        AttachmentFiles.copyBounded(ByteArrayInputStream("123456789".toByteArray()), exact, maximum = 9)
        assertEquals("123456789", exact.toString())
    }

    @Test
    fun `provider names remain metadata and cannot introduce path separators`() {
        val name = AttachmentFiles.displayName("../../home\\openclaw\u0000.json")
        assertFalse(name.contains('/'))
        assertFalse(name.contains('\\'))
        assertFalse(name.contains('\u0000'))
        assertEquals("attachment", AttachmentFiles.displayName(""))
    }

    @Test
    fun `attachment provider exports only its dedicated temporary cache subtree`() {
        val document =
            DocumentBuilderFactory
                .newInstance()
                .newDocumentBuilder()
                .parse(File("src/main/res/xml/attachment_paths.xml"))
        val paths = document.documentElement.childNodes
        val elements =
            (0 until paths.length).map { paths.item(it) }.filter {
                it.nodeType ==
                    org.w3c.dom.Node.ELEMENT_NODE
            }
        assertEquals(1, elements.size)
        assertEquals("cache-path", elements.single().nodeName)
        assertEquals(
            "message-attachments/",
            elements
                .single()
                .attributes
                .getNamedItem("path")
                .nodeValue,
        )
    }
}
