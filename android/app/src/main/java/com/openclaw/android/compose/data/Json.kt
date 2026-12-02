package com.openclaw.android.compose.data

import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject

internal val wireGson = Gson()

internal fun json(vararg values: Pair<String, Any?>): JsonObject =
    JsonObject().apply {
        values.forEach { (key, value) -> add(key, wireGson.toJsonTree(value)) }
    }

internal fun JsonObject.text(key: String): String =
    get(key)
        ?.takeIf {
            it.isJsonPrimitive && it.asJsonPrimitive.isString
        }?.asString
        .orEmpty()

internal fun JsonObject.bool(key: String): Boolean =
    get(key)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean }?.asBoolean ?: false

internal fun JsonObject.number(key: String): Long? =
    get(key)
        ?.takeIf {
            it.isJsonPrimitive &&
                it.asJsonPrimitive.isNumber
        }?.asLong

internal fun JsonObject.obj(key: String): JsonObject =
    get(key)?.takeIf { it.isJsonObject }?.asJsonObject ?: JsonObject()

internal fun JsonObject.array(key: String): JsonArray = get(key)?.takeIf { it.isJsonArray }?.asJsonArray ?: JsonArray()

internal fun JsonElement.objectOrEmpty(): JsonObject = takeIf { it.isJsonObject }?.asJsonObject ?: JsonObject()
