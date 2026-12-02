package com.openclaw.android.compose.features

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.openclaw.android.compose.data.AssistantService
import com.openclaw.android.compose.data.ChatCapabilities
import com.openclaw.android.compose.data.ChatCapabilityService
import com.openclaw.android.compose.data.ApprovalRepository
import com.openclaw.android.compose.data.Conversation
import com.openclaw.android.compose.data.Draft
import com.openclaw.android.compose.data.DraftRepository
import com.openclaw.android.compose.data.LegacyUiImporter
import com.openclaw.android.compose.data.NativeUiStore
import com.openclaw.android.compose.data.adoptHistory
import com.openclaw.android.compose.data.array
import com.openclaw.android.compose.data.insertCapability
import com.openclaw.android.compose.data.json
import com.openclaw.android.compose.data.obj
import com.openclaw.android.compose.data.objectOrEmpty
import com.openclaw.android.compose.data.projectConversation
import com.openclaw.android.compose.data.text
import com.openclaw.android.compose.design.Appearance
import com.openclaw.android.compose.gateway.GatewayCredentials
import com.openclaw.android.compose.gateway.GatewayState
import com.openclaw.android.compose.gateway.LoopbackGatewayClient
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

internal data class AssistantUiState(
    val initialized: Boolean = false,
    val migrationError: Boolean = false,
    val connection: GatewayState = GatewayState(),
    val selected: String = "",
    val sessions: List<JsonObject> = emptyList(),
    val models: List<JsonObject> = emptyList(),
    val conversation: Conversation = Conversation(""),
    val draft: Draft = Draft(),
    val appearance: Appearance = Appearance(),
    val busy: Boolean = false,
    val loading: Boolean = false,
    val error: String = "",
    val draftNotice: String = "",
    val approvals: List<JsonObject> = emptyList(),
    val approvalError: String = "",
    val capabilities: ChatCapabilities? = null,
    val capabilitiesLoading: Boolean = false,
)

/** Presentation survives tab changes and recreation; the engine remains the transcript owner. */
internal class AssistantViewModel(
    application: Application,
) : AndroidViewModel(application) {
    private val mutableState = MutableStateFlow(AssistantUiState())
    val state = mutableState.asStateFlow()
    private val storage = NativeUiStore(application)
    private var drafts: DraftRepository? = null
    private val gateway = LoopbackGatewayClient(viewModelScope, storage, ::credentials)
    private val service = AssistantService(gateway)
    private val capabilityService = ChatCapabilityService(gateway)
    private var capabilityJob: Job? = null
    private var capabilityOwner = ""
    private var capabilityGeneration = 0L
    private val approvals = ApprovalRepository(gateway, viewModelScope)
    private var sessionJob: Job? = null
    private var initialization: Job? = null
    private var historyRead = 0L
    private var eventRevision = 0L
    private var selectedGeneration = 0L
    private var persistJob: Job? = null

    init {
        initialize()
    }

    fun initialize() {
        if (initialization?.isActive == true || state.value.initialized) return
        initialization =
            viewModelScope.launch {
                mutableState.update { it.copy(migrationError = false, error = "") }
                try {
                    LegacyUiImporter(getApplication(), storage).importIfNeeded()
                    val initial =
                        withContext(Dispatchers.IO) {
                            drafts = DraftRepository(storage)
                            val selected = storage.get("androclaw.selectedSession").orEmpty()
                            AssistantUiState(
                                initialized = true,
                                selected = selected,
                                conversation = Conversation(selected),
                                draft = drafts!!.get(selected),
                                appearance =
                                    Appearance(
                                        storage.get("androclaw.theme") ?: "system",
                                        storage.get("androclaw.reduceMotion") == "1",
                                        storage.get("androclaw.reduceTransparency") == "1",
                                    ),
                            )
                        }
                    mutableState.value = initial
                    observeGateway()
                    gateway.connect()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    mutableState.update {
                        it.copy(
                            migrationError = true,
                            error = "Your existing interface data could not be imported. It has been preserved. Retry the upgrade.",
                        )
                    }
                }
            }
    }

    private suspend fun credentials(): GatewayCredentials =
        withContext(Dispatchers.IO) {
            val file = File(getApplication<Application>().filesDir, "home/.openclaw/openclaw.json")
            if (!file.isFile) return@withContext GatewayCredentials()
            val auth =
                JsonParser
                    .parseString(file.readText())
                    .asJsonObject
                    .obj("gateway")
                    .obj("auth")
            GatewayCredentials(auth.text("token").ifEmpty { null }, auth.text("password").ifEmpty { null })
        }

    private fun observeGateway() {
        viewModelScope.launch {
            approvals.state.collect { approvalState -> mutableState.update { it.copy(approvals = approvalState.items, approvalError = approvalState.error) } }
        }
        viewModelScope.launch {
            gateway.events.collect { event ->
                if (event.event == "androclaw.gap") {
                    loadHistory()
                    return@collect
                }
                val selected = state.value.selected
                if ((event.payload.text("sessionKey").ifEmpty { event.payload.text("key") }) != selected ||
                    selected.isEmpty()
                ) {
                    return@collect
                }
                if (event.event in setOf("chat", "agent")) {
                    eventRevision++
                    mutableState.update { it.copy(conversation = projectConversation(it.conversation, event)) }
                    if (event.event == "chat" &&
                        event.payload.text("state") in setOf("final", "error", "aborted")
                    ) {
                        loadHistory()
                    }
                }
                if (event.event == "session.message") loadHistory()
            }
        }
        viewModelScope.launch {
            gateway.state.collectLatest { connection ->
                mutableState.update { it.copy(connection = connection) }
                if (connection.status == "ready") {
                    refresh()
                    observeSession()
                }
            }
        }
    }

    fun refresh() {
        viewModelScope.launch {
            try {
                val epoch = gateway.state.value.epoch
                val sessions =
                    gateway
                        .request(
                            "sessions.list",
                            json("limit" to 100),
                        ).objectOrEmpty()
                        .array("sessions")
                        .filter(JsonElement::isJsonObject)
                        .map(JsonElement::getAsJsonObject)
                val models =
                    gateway
                        .request(
                            "models.list",
                        ).objectOrEmpty()
                        .array("models")
                        .filter(JsonElement::isJsonObject)
                        .map(JsonElement::getAsJsonObject)
                if (gateway.state.value.epoch ==
                    epoch
                ) {
                    mutableState.update { it.copy(sessions = sessions, models = models) }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                mutableState.update {
                    it.copy(
                        error = "The conversation list could not be refreshed. Check the connection and retry.",
                    )
                }
            }
        }
    }

    fun refreshApprovals() = approvals.refresh()

    fun addCapability(expectedSession: String, insertion: String): Boolean {
        if (state.value.selected != expectedSession || gateway.state.value.status != "ready" ||
            capabilityOwner != "${gateway.state.value.epoch}:$expectedSession" ||
            state.value.capabilities?.entries?.none { it.insertion == insertion } != false
        ) return false
        return try {
            updateText(insertCapability(state.value.draft.text, insertion))
            true
        } catch (_: IllegalArgumentException) {
            mutableState.update { it.copy(error = "Shorten your draft before adding a command or tool request.") }
            false
        }
    }

    fun loadCapabilities() {
        if (gateway.state.value.status != "ready") return
        val key = state.value.selected
        val owner = "${gateway.state.value.epoch}:$key"
        if (capabilityOwner == owner && capabilityJob?.isActive == true) return
        capabilityJob?.cancel()
        capabilityOwner = owner
        val generation = ++capabilityGeneration
        mutableState.update { it.copy(capabilities = null, capabilitiesLoading = true) }
        capabilityJob = viewModelScope.launch {
            try {
                val result = capabilityService.load(key)
                if (generation == capabilityGeneration && capabilityOwner == owner && state.value.selected == key &&
                    "${gateway.state.value.epoch}:$key" == owner && gateway.state.value.status == "ready"
                ) {
                    mutableState.update { it.copy(capabilities = result, capabilitiesLoading = false) }
                }
            } finally {
                if (generation == capabilityGeneration) mutableState.update { it.copy(capabilitiesLoading = false) }
            }
        }
    }

    fun resolveApproval(approval: JsonObject, decision: String) = mutate {
        try { approvals.resolve(approval, decision) } catch (cancelled: CancellationException) { throw cancelled } catch (error: Exception) {
            approvals.refresh()
            throw error
        }
    }

    fun select(
        key: String,
        suppliedDraft: Draft? = null,
    ) {
        if (key.length > 2048) return
        capabilityJob?.cancel()
        capabilityOwner = ""
        capabilityGeneration++
        val current = state.value
        drafts?.set(current.selected, current.draft)
        selectedGeneration++
        historyRead++
        mutableState.update {
            it.copy(
                selected = key,
                conversation = Conversation(key),
                draft =
                    suppliedDraft ?: drafts?.get(key) ?: Draft(),
                error = "",
                capabilities = null,
                capabilitiesLoading = false,
            )
        }
        viewModelScope.launch(Dispatchers.IO) { storage.put("androclaw.selectedSession", key) }
        observeSession()
    }

    private fun observeSession() {
        sessionJob?.cancel()
        val key = state.value.selected
        if (key.isEmpty() || gateway.state.value.status != "ready") return
        val epoch = gateway.state.value.epoch
        sessionJob =
            viewModelScope.launch {
                val params = json("key" to key, "subscriptionId" to UUID.randomUUID().toString())
                val subscribed = "sessions.messages.subscribe" in gateway.state.value.methods
                try {
                    if (subscribed) gateway.request("sessions.messages.subscribe", params)
                    loadHistory()
                    kotlinx.coroutines.awaitCancellation()
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (_: Exception) {
                    mutableState.update {
                        if (it.selected ==
                            key
                        ) {
                            it.copy(
                                error = "Live history could not be subscribed. Reconnect to refresh the conversation.",
                            )
                        } else {
                            it
                        }
                    }
                } finally {
                    if (subscribed && gateway.state.value.status == "ready" && gateway.state.value.epoch == epoch) {
                        viewModelScope.launch {
                            runCatching {
                                gateway.request(
                                    "sessions.messages.unsubscribe",
                                    params,
                                )
                            }
                        }
                    }
                }
            }
    }

    private fun loadHistory() {
        val key = state.value.selected
        if (key.isEmpty() || gateway.state.value.status != "ready") return
        val read = ++historyRead
        val atStart = eventRevision
        val epoch = gateway.state.value.epoch
        viewModelScope.launch {
            mutableState.update { it.copy(loading = true) }
            try {
                val history = gateway.request("chat.history", json("sessionKey" to key, "limit" to 200)).objectOrEmpty()
                if (state.value.selected == key && read == historyRead && epoch == gateway.state.value.epoch) {
                    mutableState.update {
                        it.copy(
                            conversation =
                                adoptHistory(
                                    it.conversation,
                                    history,
                                    atStart == eventRevision,
                                ),
                            loading = false,
                        )
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                if (state.value.selected == key &&
                    read == historyRead
                ) {
                    mutableState.update {
                        it.copy(
                            loading = false,
                            error = "This conversation could not be loaded. Reconnect and retry.",
                        )
                    }
                }
            }
        }
    }

    fun updateText(text: String) {
        mutableState.update { it.copy(draft = it.draft.copy(text = text.take(100_000), deliveryId = null)) }
        persistDraft()
    }

    private fun persistDraft() {
        persistJob?.cancel()
        val owner = state.value.selected
        val draft = state.value.draft
        persistJob =
            viewModelScope.launch(Dispatchers.IO) {
                delay(200)
                drafts?.set(owner, draft)
                if (drafts?.storageFailed ==
                    true
                ) {
                    mutableState.update {
                        it.copy(
                            draftNotice = "Drafts remain available while the app is open, but could not be saved on this device.",
                        )
                    }
                }
            }
    }

    fun create() =
        mutate {
            val result = service.create()
            select(result.text("key"))
            refresh()
        }

    fun send() =
        mutate {
            var key = state.value.selected
            val snapshot = state.value.draft
            if (snapshot.text.isBlank() && snapshot.attachments.isEmpty()) return@mutate
            val generation = selectedGeneration
            if (key.isEmpty()) {
                key = service.create().text("key")
                require(key.isNotBlank())
                if (generation != selectedGeneration) return@mutate
                select(key, snapshot)
            }
            val outgoing = snapshot.copy(deliveryId = snapshot.deliveryId ?: UUID.randomUUID().toString())
            withContext(Dispatchers.IO) { drafts?.set(key, outgoing) }
            mutableState.update { if (it.selected == key) it.copy(draft = outgoing) else it }
            val result = service.send(key, outgoing, guarded = true)
            withContext(Dispatchers.IO) { drafts?.set(key, Draft()) }
            mutableState.update {
                if (it.selected ==
                    key
                ) {
                    it.copy(draft = Draft(), conversation = it.conversation.copy(runId = result.text("runId")))
                } else {
                    it
                }
            }
            loadHistory()
            refresh()
        }

    fun stop() = mutate { service.stop(state.value.selected, state.value.conversation.runId) }

    fun model(value: String) =
        mutate {
            val key = state.value.selected
            if (key.isNotEmpty()) service.setModel(key, value)
            mutableState.update { it.copy(draft = it.draft.copy(model = value)) }
            persistDraft()
        }

    fun appearance(value: Appearance) {
        mutableState.update { it.copy(appearance = value) }
        viewModelScope.launch(Dispatchers.IO) {
            storage.put("androclaw.theme", value.theme)
            storage.put("androclaw.reduceMotion", if (value.reducedMotion) "1" else "0")
            storage.put("androclaw.reduceTransparency", if (value.reducedTransparency) "1" else "0")
        }
    }

    private fun mutate(action: suspend () -> Unit) {
        if (state.value.busy || gateway.state.value.status != "ready") return
        mutableState.update { it.copy(busy = true, error = "") }
        viewModelScope.launch {
            try {
                action()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                mutableState.update {
                    it.copy(
                        error = "This action could not finish. Check the connection before retrying.",
                    )
                }
            } finally {
                mutableState.update { it.copy(busy = false) }
            }
        }
    }

    override fun onCleared() {
        gateway.close()
    }
}
