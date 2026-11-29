# Experimental Android notifications

This is the 0.1 testing checkpoint, not full notification acceptance.

The foreground service owns a native authenticated Gateway observer independently of the WebView. It reads canonical approval, session, and cron metadata, restores pending information on reconnect, and projects supported events into generic Android notifications. It never sends model requests or resolves approvals. Its fixed RPC allow-list contains only reads and subscriptions.

The selected engine grants no useful scopes to an unsigned backend connection. A signed device identity is therefore required. Cross-session approval visibility additionally needs the owner's administrative scope in this engine; the observer verifies the granted scopes before reporting a connected state. The key is protected as described in [NATIVE-IDENTITY.md](NATIVE-IDENTITY.md).

Notifications omit message text, commands, paths, and credentials. They use private visibility, bounded hashed delivery receipts, category preferences, and local-time quiet hours. Quiet hours preserve alerts silently. They do not create another task scheduler, memory database, or conversation store.

Notification targets pass through a non-exported Activity and a bounded one-shot launch token before reaching the exported main Activity. Taps navigate to canonical state; approval decisions still require an explicit action inside the app. The implementation follows the official OpenClaw Android protected-handoff pattern; its MIT license is retained in APK assets.

## API 36 emulator verification — unreleased

The actual native notification scenario now passes seven checks using the real Gateway and an isolated deterministic model fixture:

- Screen-off pending approval delivery, with no prompt or command in the Android alert.
- Android notification taps open and highlight the exact approval; opening grants no permission, and explicit Deny removes the alert.
- A completed real tool turn posts a private reply alert whose Android tap opens its canonical conversation.
- All-day quiet hours use a dedicated low-importance, soundless, vibration-free channel. This stays silent through Android automatic grouping; quiet delivery is checked against the actual notification record.
- Disabling approval alerts suppresses delivery while the canonical request remains pending.
- A real background cron run stores a result, and its alert opens that exact task result sheet.
- With Android's Don't keep activities enabled through the actual developer preference UI and Activity destruction verified in `dumpsys`, the native observer continues delivery and a tap recreates the UI at the exact unapproved request.

The UI automation now handles collapsed Android notification groups, correct coordinate parsing, and reattaches to the current WebView after a notification tap. The test does not fabricate engine events or invoke PendingIntents directly. See `evidence/2026-11-29-notifications.json` and `tests/androclaw/run-notifications.mjs`.

The observer also survived actual renderer loss in a separate fault-injection scenario; see TEST-REPORT.md. Discovery-event, critical-runtime-failure, older-Android, and OEM/physical-device acceptance remain pending. Notifications remain labelled experimental until those remaining paths are verified.

Lifecycle verification was tightened after finding that writing the stored developer setting alone did not update Android's live policy. The successful rerun verifies the actual destroyed Activity before creating the pending request. The helper wakes the screen for Settings interactions and leaves the developer-options master switch unchanged, preserving ADB. A separate Activity destruction/recreation check also passed with the same native app process and a fresh UI instance (`evidence/2026-11-29-activity-recovery.json`).
