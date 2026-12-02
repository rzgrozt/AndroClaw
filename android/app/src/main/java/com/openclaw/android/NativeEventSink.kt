package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonElement
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/** Runtime operations publish independently of the presentation technology or Activity lifetime. */
fun interface NativeEventSink {
    fun emit(
        type: String,
        data: Any?,
    )
}

data class NativeEvent(
    val type: String,
    val data: JsonElement,
)

/** Transient notifications; durable operation state is always queried again when a screen resumes. */
class NativeEventBus : NativeEventSink {
    private val gson = Gson()
    private val mutableEvents =
        MutableSharedFlow<NativeEvent>(
            extraBufferCapacity = 128,
            onBufferOverflow = BufferOverflow.DROP_OLDEST,
        )
    val events: SharedFlow<NativeEvent> = mutableEvents.asSharedFlow()

    override fun emit(
        type: String,
        data: Any?,
    ) {
        mutableEvents.tryEmit(NativeEvent(type, gson.toJsonTree(data ?: emptyMap<String, Any>())))
    }

    companion object {
        /** Long-running operations and recreated Activities must share the same event stream. */
        val process = NativeEventBus()
    }
}
