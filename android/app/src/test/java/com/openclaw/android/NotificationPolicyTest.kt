package com.openclaw.android

import com.google.gson.Gson
import com.google.gson.JsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class NotificationPolicyTest {
    private fun json(value: String) = Gson().fromJson(value, JsonObject::class.java)

    @Test fun `quiet hours handle midnight boundaries without muting the whole daytime`() {
        val settings = NoticeSettings(quietEnabled = true)
        assertTrue(settings.quietAt(23 * 60))
        assertTrue(settings.quietAt(7 * 60 + 59))
        assertFalse(settings.quietAt(8 * 60))
        assertFalse(settings.quietAt(21 * 60 + 59))
        assertTrue(settings.copy(quietStart = 600, quietEnd = 600).quietAt(200))
        assertFalse(settings.copy(quietEnabled = false).quietAt(0))
    }

    @Test fun `daytime quiet hours and granular preferences stay independent`() {
        val settings = NoticeSettings(quietEnabled = true, quietStart = 600, quietEnd = 720, approvals = false)
        assertTrue(settings.quietAt(600))
        assertFalse(settings.quietAt(720))
        assertFalse(settings.allows("approvals"))
        assertTrue(settings.allows("tasks"))
        assertFalse(settings.allows("unknown"))
        assertFalse(settings.copy(enabled = false).allows("tasks"))
    }

    @Test fun `approval metadata never copies command secrets into its notification route`() {
        val payload =
            json(
                """{"id":"approval-a","expiresAtMs":2000,"request":{
                    "command":"echo secret-key-123","cwd":"/private/home","sessionKey":"agent:main:a"}}""",
            )
        val notice = NotificationEvents.approval(payload, 1000)!!
        assertEquals("approvals", notice.kind)
        assertEquals("approval-a", notice.route.approvalId)
        assertEquals("agent:main:a", notice.route.sessionKey)
        assertFalse(Gson().toJson(notice).contains("secret-key"))
        assertNull(NotificationEvents.approval(payload, 2000))
    }

    @Test fun `stream fragments and silent heartbeat responses do not create reply alerts`() {
        val delta =
            json("""{"state":"delta","sessionKey":"agent:main:a","runId":"run-a","message":{"content":"Working"}}""")
        assertNull(NotificationEvents.from("chat", delta, 1000, 0))
        for (text in listOf("NO_REPLY", "HEARTBEAT_OK", " ")) {
            assertFalse(NotificationEvents.hasReply(json(Gson().toJson(mapOf("content" to text)))))
        }
        assertTrue(NotificationEvents.hasReply(json("""{"content":[{"type":"text","text":"A finding"}]}""")))
    }

    @Test fun `completion and cron metadata route to canonical state and skip stale results`() {
        val session = json("""{"key":"agent:main:a","lastRunId":"run-a","status":"done","endedAt":1500}""")
        assertNull(NotificationEvents.session(session, 2000))
        assertEquals("assistant", NotificationEvents.session(session, 1000)!!.route.destination)
        session.addProperty("key", "agent:main:cron:job-a")
        assertNull(NotificationEvents.session(session, 1000))
        val cron = json("""{"action":"finished","jobId":"job-a","runAtMs":1500,"sessionKey":"agent:main:cron:job-a"}""")
        assertEquals("job-a", NotificationEvents.cron(cron)!!.route.jobId)
        cron.addProperty("action", "started")
        assertNull(NotificationEvents.cron(cron))
    }

    @Test fun `notification launch tokens are one shot and reject fabricated targets`() {
        val target = NotificationRoute("assistant", "agent:main:a")
        val token = NotificationLaunches.put(target)
        assertNull(NotificationLaunches.take("forged"))
        assertEquals(target, NotificationLaunches.take(token))
        assertNull(NotificationLaunches.take(token))
        assertFalse(NotificationRoute("https://external.example").valid())
        assertFalse(NotificationRoute("assistant", "session\ninvalid").valid())
    }
}
