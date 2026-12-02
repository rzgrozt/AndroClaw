package com.openclaw.android.compose.data

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.openclaw.android.compose.gateway.GatewayClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class ApprovalState(val items: List<JsonObject> = emptyList(), val error: String = "")

/** One canonical approval projection, including events arriving during an in-flight restoration. */
internal class ApprovalRepository(
    private val client: GatewayClient,
    private val scope: CoroutineScope,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private data class Change(val id: String, val approval: JsonObject?)
    private val mutableState = MutableStateFlow(ApprovalState())
    val state = mutableState.asStateFlow()
    private var generation = 0L
    private var replay: MutableList<Change>? = null

    init {
        scope.launch {
            client.events.collect { event ->
                when (event.event) {
                    "androclaw.reconnected", "androclaw.gap" -> refresh()
                    "exec.approval.requested", "exec.approval.resolved" -> {
                        val id = event.payload.text("id")
                        if (id.isNotEmpty()) change(Change(id, event.payload.takeIf { event.event == "exec.approval.requested" }))
                    }
                }
            }
        }
        scope.launch {
            while (true) {
                delay(1000)
                val current = state.value
                if (current.items.any { expired(it) }) publish(current.items, current.error)
            }
        }
    }

    private fun expired(item: JsonObject): Boolean = item.number("expiresAtMs")?.let { it <= now() } ?: false
    private fun apply(items: List<JsonObject>, change: Change): List<JsonObject> = items.filterNot { it.text("id") == change.id } + listOfNotNull(change.approval)
    private fun publish(items: List<JsonObject>, error: String = "") { mutableState.value = ApprovalState(items.filterNot(::expired), error) }
    private fun change(change: Change) { replay?.add(change); publish(apply(state.value.items, change), state.value.error) }

    fun refresh() {
        val owner = ++generation
        if ("exec.approval.list" !in client.state.value.methods) {
            publish(emptyList(), "This engine cannot restore pending command approvals.")
            return
        }
        val changes = mutableListOf<Change>()
        replay = changes
        scope.launch {
            try {
                val result = client.request("exec.approval.list")
                require(result.isJsonArray)
                if (owner == generation) publish(changes.fold(result.asJsonArray.filter(JsonElement::isJsonObject).map(JsonElement::getAsJsonObject), ::apply))
            } catch (cancelled: CancellationException) { throw cancelled } catch (_: Exception) {
                if (owner == generation) publish(state.value.items, "Pending approvals could not be refreshed. Reconnect before making a decision.")
            } finally { if (owner == generation) replay = null }
        }
    }

    suspend fun resolve(approval: JsonObject, decision: String) {
        require(decision in setOf("deny", "allow-once"))
        check(state.value.error.isEmpty() && client.state.value.status == "ready") { "Reconnect and refresh approvals before making a decision." }
        check(!expired(approval)) { "This request has expired." }
        val allowed = approval.obj("request").get("allowedDecisions")
        require(allowed == null || allowed.isJsonArray && allowed.asJsonArray.any { it.asString == decision })
        client.request("exec.approval.resolve", json("id" to approval.text("id"), "decision" to decision))
        change(Change(approval.text("id"), null))
    }
}
