package com.openclaw.android

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.speech.RecognizerIntent
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException

/** User-initiated Android pickers. No broad file or microphone access is granted to the app. */
class UserInputs(
    private val activity: MainActivity,
    private val events: NativeEventSink,
) {
    data class Dictation(
        val status: String,
        val text: String? = null,
    )

    private var files: ValueCallback<Array<Uri>>? = null
    private var speech: CompletableDeferred<Dictation>? = null
    private var closed = false
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val filePicker =
        activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val selected =
                WebChromeClient.FileChooserParams
                    .parseResult(result.resultCode, result.data)
                    ?.filter { AttachmentFiles.acceptsSource(it.scheme, it.authority, authority) }
                    ?.toTypedArray()
            if (selected.isNullOrEmpty()) {
                files?.onReceiveValue(null)
                files = null
            } else {
                prepareFiles(selected)
            }
        }

    private val authority get() = "${activity.packageName}.attachments"

    private fun prepareFiles(uris: Array<Uri>) {
        events.emit("attachment_state", mapOf("preparing" to true))
        scope.launch {
            var error: String? = null
            val prepared = mutableListOf<File>()
            val copied =
                try {
                    if (uris.size > MAX_FILES) throw IOException("Too many files")
                    uris.map { uri -> prepareOne(uri, prepared) }.toTypedArray()
                } catch (cancelled: CancellationException) {
                    prepared.forEach { it.delete() }
                    throw cancelled
                } catch (_: Exception) {
                    prepared.forEach { it.delete() }
                    error = "Could not prepare the selection. Choose up to four readable files, each below 8 MB."
                    null
                }
            withContext(Dispatchers.Main) {
                if (!closed) {
                    files?.onReceiveValue(copied)
                    files = null
                    events.emit("attachment_state", mapOf("preparing" to false, "error" to error))
                }
            }
        }
    }

    private fun prepareOne(
        uri: Uri,
        prepared: MutableList<File>,
    ): Uri {
        val root = File(activity.cacheDir, "message-attachments").apply { mkdirs() }
        check(root.canonicalFile.parentFile == activity.cacheDir.canonicalFile)
        // Flat cache only: deletion never follows directories or symlinks into user state.
        root
            .listFiles()
            ?.filter { it.isFile && System.currentTimeMillis() - it.lastModified() > MAX_CACHE_AGE_MS }
            ?.forEach { it.delete() }
        val suppliedName =
            activity.contentResolver
                .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
                .orEmpty()
        val name = AttachmentFiles.displayName(suppliedName)
        val file = File.createTempFile("picked-", "-$name", root)
        try {
            activity.contentResolver.openInputStream(uri)?.use { input ->
                file.outputStream().use { output -> AttachmentFiles.copyBounded(input, output) }
            } ?: throw IOException("Unreadable selection")
            file.setReadable(false, false)
            file.setReadable(true, true)
            file.setWritable(false, false)
            file.setWritable(true, true)
            prepared.add(file)
            return FileProvider.getUriForFile(activity, authority, file, name)
        } catch (error: Exception) {
            file.delete()
            throw error
        }
    }

    private val recognizer =
        activity.registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val text =
                if (result.resultCode == Activity.RESULT_OK) {
                    result.data
                        ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                        ?.firstOrNull()
                        ?.trim()
                } else {
                    null
                }
            speech?.complete(if (text.isNullOrBlank()) Dictation("cancelled") else Dictation("ok", text.take(MAX_TEXT)))
            speech = null
        }

    fun chooseFiles(
        view: WebView,
        callback: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams,
    ): Boolean {
        if (closed || !TrustedAppContent.allowed(Uri.parse(view.url.orEmpty()))) return false
        if (files != null) {
            callback.onReceiveValue(null)
            return true
        }
        files = callback
        try {
            filePicker.launch(params.createIntent().addCategory(Intent.CATEGORY_OPENABLE))
        } catch (_: ActivityNotFoundException) {
            files?.onReceiveValue(null)
            files = null
        }
        return true
    }

    suspend fun dictate(preferOffline: Boolean): Dictation =
        withContext(Dispatchers.Main) {
            if (closed || speech != null) return@withContext Dictation("busy")
            val intent =
                Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, preferOffline)
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, "Dictate a message")
            if (intent.resolveActivity(activity.packageManager) == null) return@withContext Dictation("unavailable")
            val result = CompletableDeferred<Dictation>()
            speech = result
            try {
                recognizer.launch(intent)
                result.await()
            } catch (_: ActivityNotFoundException) {
                Dictation("unavailable")
            } finally {
                if (speech === result) speech = null
            }
        }

    fun close() {
        closed = true
        scope.cancel()
        files?.onReceiveValue(null)
        files = null
        speech?.cancel()
        speech = null
    }

    private companion object {
        const val MAX_TEXT = 100_000
        const val MAX_FILES = 4
        const val MAX_CACHE_AGE_MS = 30L * 60 * 1000
    }
}
