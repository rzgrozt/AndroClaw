package com.openclaw.android.compose.data

import com.google.gson.JsonArray
import com.google.gson.JsonParser

internal data class Attachment(
    val id: String,
    val type: String,
    val mimeType: String,
    val fileName: String,
    val content: String,
    val sizeBytes: Long,
)

internal data class Draft(
    val text: String = "",
    val model: String? = null,
    val deliveryId: String? = null,
    val attachments: List<Attachment> = emptyList(),
    val hadAttachments: Boolean = false,
)

internal object DraftCodec {
    const val MAX_DRAFTS = 32
    const val MAX_SERIALIZED = 512_000
    const val MAX_TEXT = 100_000

    fun decode(raw: String): LinkedHashMap<String, Draft> {
        require(raw.length <= MAX_SERIALIZED) { "Oversized draft cache" }
        val entries = JsonParser.parseString(raw).asJsonArray
        require(entries.size() <= MAX_DRAFTS)
        return linkedMapOf<String, Draft>().apply {
            entries.forEach { entry ->
                require(entry.isJsonArray && entry.asJsonArray.size() == 2)
                val pair = entry.asJsonArray
                val key = pair[0].asString
                val value = pair[1].asJsonObject
                require(key.length <= 2048 && value.has("text") && value.text("text").length <= MAX_TEXT)
                val model = value.text("model").takeIf { it.isNotEmpty() && it.length <= 512 }
                val delivery = value.text("deliveryId").takeIf { Regex("[a-zA-Z0-9-]{1,128}").matches(it) }
                put(key, Draft(value.text("text"), model, delivery, hadAttachments = value.bool("hadAttachments")))
            }
        }
    }

    fun encode(drafts: Map<String, Draft>): String {
        val entries =
            drafts.filterValues {
                it.text.isNotEmpty() ||
                    it.attachments.isNotEmpty() ||
                    !it.model.isNullOrEmpty() ||
                    it.hadAttachments
            }
        require(entries.size <= MAX_DRAFTS)
        val raw =
            JsonArray()
                .apply {
                    entries.forEach { (key, draft) ->
                        require(key.length <= 2048 && draft.text.length <= MAX_TEXT)
                        add(
                            JsonArray().apply {
                                add(key)
                                add(
                                    json(
                                        "text" to draft.text,
                                        "model" to draft.model,
                                        "deliveryId" to draft.deliveryId,
                                        "hadAttachments" to (draft.hadAttachments || draft.attachments.isNotEmpty()),
                                    ),
                                )
                            },
                        )
                    }
                }.toString()
        require(raw.length <= MAX_SERIALIZED)
        return raw
    }
}

internal class DraftRepository(
    private val storage: UiStorage,
) {
    private val drafts = linkedMapOf<String, Draft>()
    var storageFailed = false
        private set

    init {
        try {
            storage.get(KEY)?.let { drafts.putAll(DraftCodec.decode(it)) }
        } catch (_: Exception) {
            storageFailed =
                true
        }
    }

    @Synchronized fun get(key: String): Draft = drafts[key] ?: Draft()

    @Synchronized fun set(
        key: String,
        draft: Draft,
    ) {
        drafts[key] = draft
        try {
            storage.put(KEY, DraftCodec.encode(drafts))
            storageFailed = false
        } catch (
            _: Exception,
        ) {
            storageFailed =
                true
        }
    }

    companion object {
        const val KEY = "androclaw.drafts.v1"
    }
}
