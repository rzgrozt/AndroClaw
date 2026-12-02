package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class ArchiveCompatibilityTest {
    private val complete = """{"adaptation":"archive-noreplace-v1","supported":true,"targets":3,"changed":3,"clean":true}"""

    @Test fun `only an explicit complete adapter result permits Gateway launch`() {
        assertTrue(ArchiveCompatibility.accepted(0, complete))
        assertTrue(ArchiveCompatibility.accepted(0, complete.replace("\"changed\":3", "\"changed\":0")))
        assertFalse(ArchiveCompatibility.accepted(1, complete))
        assertFalse(ArchiveCompatibility.accepted(0, ""))
        assertFalse(ArchiveCompatibility.accepted(0, "done"))
    }

    @Test fun `unsupported partial and malformed reports fail closed`() {
        for (report in listOf(
            complete.replace("\"supported\":true", "\"supported\":false"),
            complete.replace("\"clean\":true", "\"clean\":false"),
            complete.replace("\"targets\":3", "\"targets\":2"),
            complete.replace("\"targets\":3", "\"targets\":\"3\""),
            complete.replace("\"changed\":3", "\"changed\":4"),
            complete.replace("\"supported\":true", "\"supported\":\"true\""),
            complete.replace("archive-noreplace-v1", "unknown-adapter"),
            "[true]",
            " ".repeat(4097),
        )) assertFalse(ArchiveCompatibility.accepted(0, report))
    }
}
