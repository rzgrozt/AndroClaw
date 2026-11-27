package com.openclaw.android

import android.content.res.AssetManager
import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

/** Serve only APK-owned content at a secure origin. Never expose private runtime files to the browser. */
internal object TrustedAppContent {
    const val ORIGIN = "https://appassets.androidplatform.net"
    const val ENTRY = "$ORIGIN/www/index.html"
    private const val HTTP_OK = 200
    private const val HTTP_FORBIDDEN = 403
    private const val CSP =
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
            "img-src 'self' data: blob:; font-src 'self'; connect-src ws://127.0.0.1:18789; " +
            "base-uri 'none'; object-src 'none'; frame-src 'none'; form-action 'none'"

    fun allowed(uri: Uri): Boolean =
        uri.scheme == "https" &&
            uri.host == "appassets.androidplatform.net" &&
            uri.port == -1 &&
            uri.userInfo == null &&
            uri.path?.startsWith("/www/") == true

    fun response(
        assets: AssetManager,
        uri: Uri,
    ): WebResourceResponse {
        if (!allowed(uri)) return refused()
        val path = uri.path?.removePrefix("/") ?: return refused()
        if (path.split('/').any { it == "." || it == ".." } || path.contains('\\')) return refused()
        return runCatching {
            val mime =
                when (path.substringAfterLast('.')) {
                    "html" -> "text/html"
                    "js" -> "application/javascript"
                    "css" -> "text/css"
                    "svg" -> "image/svg+xml"
                    "png" -> "image/png"
                    "woff2" -> "font/woff2"
                    else -> "application/octet-stream"
                }
            WebResourceResponse(
                mime,
                "UTF-8",
                HTTP_OK,
                "OK",
                mapOf(
                    "Content-Security-Policy" to CSP,
                    "X-Content-Type-Options" to "nosniff",
                    "Cache-Control" to "no-store",
                ),
                assets.open(path),
            )
        }.getOrElse { refused() }
    }

    private fun refused() =
        WebResourceResponse(
            "text/plain",
            "UTF-8",
            HTTP_FORBIDDEN,
            "Forbidden",
            emptyMap(),
            ByteArrayInputStream(ByteArray(0)),
        )
}
