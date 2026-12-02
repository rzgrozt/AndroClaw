package com.openclaw.android.compose

import com.google.gson.JsonObject
import com.openclaw.android.compose.data.Attachment
import com.openclaw.android.compose.data.Draft
import com.openclaw.android.compose.data.DraftCodec
import com.openclaw.android.compose.data.DraftRepository
import com.openclaw.android.compose.data.LegacyUiSnapshot
import com.openclaw.android.compose.data.UiStorage
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test

class DraftMigrationTest {
    @Test fun `drafts preserve text model and delivery identity but require attachment reselection`() {
        val draft =
            Draft(
                "unsent",
                "provider/model",
                "fixture-delivery",
                listOf(Attachment("id", "file", "text/plain", "secret-name.txt", "SECRET_BYTES", 12)),
            )
        val raw = DraftCodec.encode(mapOf("session" to draft))
        assertFalse(raw.contains("secret-name"))
        assertFalse(raw.contains("SECRET_BYTES"))
        val restored = DraftCodec.decode(raw).getValue("session")
        assertEquals("unsent", restored.text)
        assertEquals("fixture-delivery", restored.deliveryId)
        assertEquals("provider/model", restored.model)
        assertTrue(restored.attachments.isEmpty())
        assertTrue(restored.hadAttachments)
    }

    @Test fun `persistence failure preserves all in-memory input`() {
        val storage =
            object : UiStorage {
                override fun get(key: String): String? = null

                override fun put(
                    key: String,
                    value: String?,
                ) {
                    error("Storage full")
                }
            }
        val repository = DraftRepository(storage)
        repository.set("session", Draft("keep this"))
        assertEquals("keep this", repository.get("session").text)
        assertTrue(repository.storageFailed)
    }

    @Test fun `oversized migration and corrupted identities fail before state can be imported`() {
        assertThrows(IllegalArgumentException::class.java) {
            DraftCodec.encode(
                (0..32).associate {
                    "session-$it" to
                        Draft("text")
                },
            )
        }
        assertThrows(IllegalArgumentException::class.java) { DraftCodec.decode(" ".repeat(512_001)) }
        val legacy = JsonObject().apply { addProperty("androclaw.device.private.v1", "invalid") }
        assertThrows(IllegalArgumentException::class.java) { LegacyUiSnapshot.validate(legacy) }
    }

    @Test fun `migration ignores unrelated storage and preserves original UI keys`() {
        val source =
            JsonObject().apply {
                addProperty("unrelated", "not imported")
                addProperty("androclaw.theme", "dark")
                addProperty("androclaw.reduceTransparency", "1")
                addProperty("androclaw.drafts.v1", DraftCodec.encode(mapOf("session" to Draft("text"))))
            }
        val migrated = LegacyUiSnapshot.validate(source)
        assertFalse(migrated.containsKey("unrelated"))
        assertEquals("dark", migrated["androclaw.theme"])
        assertEquals("text", DraftCodec.decode(migrated.getValue("androclaw.drafts.v1")).getValue("session").text)
    }
}
