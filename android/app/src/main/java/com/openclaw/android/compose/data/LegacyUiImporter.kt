package com.openclaw.android.compose.data

import android.annotation.SuppressLint
import android.content.Context
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.openclaw.android.TrustedAppContent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.ByteArrayInputStream
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** The only production WebView use in the target architecture: read existing origin storage once. */
internal class LegacyUiImporter(
    private val context: Context,
    private val store: NativeUiStore,
) {
    suspend fun importIfNeeded() {
        if (withContext(Dispatchers.IO) { store.imported() }) return
        // Do not instantiate Chromium on a fresh installation.
        if (!File(context.applicationInfo.dataDir, "app_webview").exists()) {
            withContext(Dispatchers.IO) { store.import(JsonObject()) }
            return
        }
        val snapshot = readOrigin()
        withContext(Dispatchers.IO) { store.import(snapshot) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private suspend fun readOrigin(): JsonObject =
        withContext(Dispatchers.Main) {
            val view = WebView(context)
            try {
                view.settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = false
                    allowContentAccess = false
                    javaScriptCanOpenWindowsAutomatically = false
                    setSupportMultipleWindows(false)
                    blockNetworkLoads = true
                }
                withTimeout(15_000) {
                    suspendCancellableCoroutine { continuation ->
                        view.webViewClient =
                            object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(
                                    view: WebView,
                                    request: WebResourceRequest,
                                ): Boolean = request.url.toString() != ENTRY

                                override fun shouldInterceptRequest(
                                    view: WebView,
                                    request: WebResourceRequest,
                                ): WebResourceResponse =
                                    if (request.url.toString() == ENTRY) {
                                        WebResourceResponse(
                                            "text/html",
                                            "UTF-8",
                                            200,
                                            "OK",
                                            mapOf(
                                                "Content-Security-Policy" to
                                                    "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
                                                "Cache-Control" to "no-store",
                                            ),
                                            ByteArrayInputStream(
                                                "<!doctype html><title>Local upgrade</title>".toByteArray(),
                                            ),
                                        )
                                    } else {
                                        WebResourceResponse(
                                            "text/plain",
                                            "UTF-8",
                                            403,
                                            "Forbidden",
                                            emptyMap(),
                                            ByteArrayInputStream(ByteArray(0)),
                                        )
                                    }

                                override fun onPageFinished(
                                    webView: WebView,
                                    url: String,
                                ) {
                                    if (url != ENTRY || !continuation.isActive) return
                                    // No native interface is exposed. Untrusted page content is never loaded.
                                    webView.evaluateJavascript(EXPORT) { encoded ->
                                        if (!continuation.isActive) return@evaluateJavascript
                                        try {
                                            require(encoded.length <= 2_097_152)
                                            val raw = JsonParser.parseString(encoded).asString
                                            continuation.resume(JsonParser.parseString(raw).asJsonObject)
                                        } catch (_: Exception) {
                                            continuation.resumeWithException(
                                                IllegalStateException(
                                                    "Existing interface data could not be read. Retry the upgrade.",
                                                ),
                                            )
                                        }
                                    }
                                }
                            }
                        view.loadDataWithBaseURL(
                            ENTRY,
                            "<!doctype html><title>Local upgrade</title>",
                            "text/html",
                            "UTF-8",
                            null,
                        )
                    }
                }
            } finally {
                view.stopLoading()
                view.destroy()
            }
        }

    companion object {
        private const val ENTRY = "${TrustedAppContent.ORIGIN}/native-ui-import.html"
        private val EXPORT =
            """
            (function(){
              var values={};
              var allowed=['androclaw.onboarded','androclaw.theme','androclaw.reduceMotion',
                'androclaw.reduceTransparency','androclaw.selectedSession','androclaw.lastRestoreId',
                'androclaw.provider-login.v1','androclaw.drafts.v1','androclaw.device.private.v1','locale'];
              for(var i=0;i<localStorage.length;i++){
                var key=localStorage.key(i);
                if(allowed.indexOf(key)>=0 || key.indexOf('androclaw.token.')===0) values[key]=localStorage.getItem(key);
              }
              return JSON.stringify(values);
            })()
            """.trimIndent()
    }
}
