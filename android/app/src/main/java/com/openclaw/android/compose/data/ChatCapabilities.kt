package com.openclaw.android.compose.data

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.openclaw.android.compose.gateway.GatewayClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope

internal data class ChatCapability(
    val id: String,
    val kind: String,
    val label: String,
    val description: String,
    val detail: String,
    val insertion: String? = null,
)

internal data class ChatCapabilities(
    val entries: List<ChatCapability> = emptyList(),
    val warnings: List<String> = emptyList(),
)

internal fun capabilityAgent(sessionKey: String): String? =
    if (sessionKey.isEmpty()) "main" else Regex("^agent:([^:]+):").find(sessionKey)?.groupValues?.get(1)

internal fun slashQuery(draft: String): String? = Regex("^/([^\\s/]*)$").matchEntire(draft)?.groupValues?.get(1)

internal fun insertCapability(draft: String, insertion: String): String {
    val remainder = if (draft.startsWith('/')) draft.replaceFirst(Regex("^/\\S*\\s?"), "") else draft
    val result = "${insertion.trimEnd()} $remainder"
    require(result.length <= DraftCodec.MAX_TEXT)
    return result
}

/** Read-only catalogs from the installed engine. No local alias generation or tool invocation. */
internal class ChatCapabilityService(private val client: GatewayClient) {
    suspend fun load(sessionKey: String): ChatCapabilities = coroutineScope {
        val agent = capabilityAgent(sessionKey)
        val scope = JsonObject().apply {
            agent?.let { addProperty("agentId", it) }
            if (sessionKey.isNotEmpty()) addProperty("sessionKey", sessionKey)
        }
        val methods = client.state.value.methods
        val effective = sessionKey.isNotEmpty() && "tools.effective" in methods
        val toolMethod = if (effective) "tools.effective" else "tools.catalog"
        val requests = listOf(
            "commands.list" to scope.deepCopy().apply {
                addProperty("scope", "text")
                addProperty("includeArgs", true)
            },
            toolMethod to if (effective) scope else JsonObject().apply {
                agent?.let { addProperty("agentId", it) }
                addProperty("includePlugins", true)
            },
            "skills.status" to scope,
            "plugins.list" to JsonObject(),
        )
        val results = requests.map { (method, params) ->
            async {
                if (method !in methods) return@async JsonObject() to "$method is not available in this engine."
                try {
                    client.request(method, params).objectOrEmpty() to ""
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    JsonObject() to "Could not refresh $method. Retry when connected."
                }
            }
        }.awaitAll()
        ChatCapabilities(
            normalizeChatCapabilities(results[0].first, results[1].first, results[2].first, results[3].first, effective),
            results.map { it.second }.filter(String::isNotEmpty),
        )
    }
}

internal fun normalizeChatCapabilities(
    commands: JsonObject,
    tools: JsonObject,
    skills: JsonObject,
    plugins: JsonObject,
    effective: Boolean,
): List<ChatCapability> {
    val entries = mutableListOf<ChatCapability>()
    val skillNames = mutableSetOf<String>()
    commands.records("commands").forEach { command ->
        if (command.text("scope") !in setOf("text", "both")) return@forEach
        val alias = command.array("textAliases").firstOrNull {
            it.isJsonPrimitive && it.asJsonPrimitive.isString && Regex("^/[a-zA-Z0-9][a-zA-Z0-9_:-]{0,199}$").matches(it.asString)
        }?.asString ?: return@forEach
        val kind = when (command.text("source")) {
            "skill" -> "skill"
            "plugin" -> "plugin"
            else -> "command"
        }
        val skillName = command.text("skillDisplayName").take(NAME_LIMIT)
        if (kind == "skill") {
            skillNames += skillName.lowercase(java.util.Locale.ROOT)
            skillNames += command.text("name").take(NAME_LIMIT).lowercase(java.util.Locale.ROOT)
        }
        val source = when (kind) {
            "skill" -> "Skill"
            "plugin" -> "Plugin command"
            else -> "OpenClaw command"
        }
        entries += ChatCapability(
            "command:$alias", kind, alias, command.text("description").take(DESCRIPTION_LIMIT),
            listOf(skillName, source).filter(String::isNotEmpty).joinToString(" · "), alias,
        )
    }
    tools.records("groups").asSequence()
        .flatMap { group -> group.records("tools").asSequence().map { group to it } }
        .take(RECORD_LIMIT).forEach toolLoop@{ (group, tool) ->
            val id = tool.text("id")
            if (!Regex("^[a-zA-Z0-9_.:-]{1,200}$").matches(id)) return@toolLoop
            val denied = tool.bool("deniedBySession")
            val origin = tool.text("pluginId").ifEmpty { tool.text("mcpServer") }.ifEmpty { group.text("label") }.take(NAME_LIMIT)
            val availability = when {
                denied -> "Blocked for this conversation"
                effective -> "Available to this conversation"
                else -> "Availability checked by OpenClaw on send"
            }
            entries += ChatCapability(
                "tool:$id", "tool", tool.text("label").take(NAME_LIMIT).ifEmpty { id },
                tool.text("description").take(DESCRIPTION_LIMIT),
                listOf(id, origin, availability).filter(String::isNotEmpty).joinToString(" · "),
                if (denied) null else "Use the \"$id\" tool to",
            )
    }
    skills.records("skills").forEach { skill ->
        val name = skill.text("name").take(NAME_LIMIT)
        if (name.isEmpty() || name.lowercase(java.util.Locale.ROOT) in skillNames) return@forEach
        val missing = skill.obj("missing")
        val requirements = listOf("bins", "anyBins", "env", "config", "os").flatMap { key ->
            missing.array(key).filter { it.isJsonPrimitive && it.asJsonPrimitive.isString }
                .map { it.asString.take(REQUIREMENT_LIMIT) }.filter(String::isNotEmpty)
        }
        val reason = when {
            skill.bool("disabled") -> "Disabled in OpenClaw"
            skill.bool("blockedByAgentFilter") -> "Not enabled for this assistant"
            skill.bool("blockedByAllowlist") -> "Blocked by skill policy"
            requirements.isNotEmpty() -> "Needs: ${requirements.joinToString(", ")}"
            skill.get("userInvocable")?.let { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean && !it.asBoolean } == true -> "Model-only skill"
            else -> "Not exposed as a chat command"
        }
        entries += ChatCapability("skill:$name", "skill", name, skill.text("description").take(DESCRIPTION_LIMIT), reason)
    }
    plugins.records("plugins").forEach { plugin ->
        val id = plugin.text("id").take(NAME_LIMIT)
        if (id.isEmpty()) return@forEach
        val status = plugin.text("state").take(REQUIREMENT_LIMIT).ifEmpty { if (plugin.bool("enabled")) "Enabled" else "Disabled" }
        entries += ChatCapability(
            "plugin:$id", "plugin", plugin.text("name").take(NAME_LIMIT).ifEmpty { id },
            plugin.text("description").take(DESCRIPTION_LIMIT),
            "$id · $status · Commands and tools appear separately",
        )
    }
    return entries.associateBy(ChatCapability::id).values.take(ENTRY_LIMIT)
}

private fun JsonObject.records(key: String): List<JsonObject> =
    array(key).take(RECORD_LIMIT).filter(JsonElement::isJsonObject).map(JsonElement::getAsJsonObject)

private const val RECORD_LIMIT = 500
private const val ENTRY_LIMIT = 1500
private const val NAME_LIMIT = 200
private const val DESCRIPTION_LIMIT = 500
private const val REQUIREMENT_LIMIT = 100
