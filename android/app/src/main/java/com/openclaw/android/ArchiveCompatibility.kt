package com.openclaw.android

import com.google.gson.JsonParser

/** Accept only the signed adapter's explicit completed result, never a successful process alone. */
internal object ArchiveCompatibility {
    val assets = listOf(
        "android-private-boundary.mjs",
        "archive-publication-fallback.mjs",
        "androclaw-archive-patch.mjs",
    )

    fun accepted(exitCode: Int, output: String): Boolean {
        if (exitCode != 0 || output.length > MAX_RESULT_CHARS) return false
        return runCatching {
            val result = JsonParser.parseString(output).asJsonObject
            val adaptation = result.get("adaptation")
            val supported = result.get("supported")
            val clean = result.get("clean")
            adaptation?.isJsonPrimitive == true && adaptation.asJsonPrimitive.isString &&
                adaptation.asString == "archive-noreplace-v1" &&
                supported?.isJsonPrimitive == true && supported.asJsonPrimitive.isBoolean && supported.asBoolean &&
                clean?.isJsonPrimitive == true && clean.asJsonPrimitive.isBoolean && clean.asBoolean &&
                result.get("targets")?.toString() == "3" &&
                result.get("changed")?.toString() in setOf("0", "1", "2", "3")
        }.getOrDefault(false)
    }

    private const val MAX_RESULT_CHARS = 4096
}
