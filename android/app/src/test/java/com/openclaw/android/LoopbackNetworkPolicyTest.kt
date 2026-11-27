package com.openclaw.android

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

class LoopbackNetworkPolicyTest {
    @Test
    fun `cleartext is restricted to the literal loopback address used by the Gateway`() {
        val factory = DocumentBuilderFactory.newInstance()
        val policy = factory.newDocumentBuilder().parse(File("src/main/res/xml/network_security_config.xml"))
        val base = policy.getElementsByTagName("base-config").item(0)
        assertEquals("false", base.attributes.getNamedItem("cleartextTrafficPermitted").nodeValue)
        val groups = policy.getElementsByTagName("domain-config")
        assertEquals(1, groups.length)
        assertEquals(
            "true",
            groups
                .item(0)
                .attributes
                .getNamedItem("cleartextTrafficPermitted")
                .nodeValue,
        )
        val domains = policy.getElementsByTagName("domain")
        assertEquals(1, domains.length)
        assertEquals("127.0.0.1", domains.item(0).textContent.trim())
        assertEquals(
            "false",
            domains
                .item(0)
                .attributes
                .getNamedItem("includeSubdomains")
                .nodeValue,
        )
        factory.isNamespaceAware = true
        val manifest = factory.newDocumentBuilder().parse(File("src/main/AndroidManifest.xml"))
        val application = manifest.getElementsByTagName("application").item(0)
        assertEquals(
            "@xml/network_security_config",
            application.attributes
                .getNamedItemNS(
                    "http://schemas.android.com/apk/res/android",
                    "networkSecurityConfig",
                ).nodeValue,
        )
    }
}
