# Experimental notifications in AndroClaw 0.2

Notification controls and native delivery are implemented. **Complete acceptance of the current UI routes remains unverified.** The latest completed application run passed screen-off private approval delivery and exact approval tap/Deny behavior, then its reply fixture selected an older same-title notification. The corrected fixture isolates that target; the follow-up cloud Android run was canceled at the user's request before full acceptance.

Use [TEST-REPORT.md](TEST-REPORT.md) and [UI-TEST-REPORT.md](UI-TEST-REPORT.md) for current results. The seven-check record below is a historical native implementation checkpoint, not a claim that the later 0.2 UI route suite passed.

## Current controls and ownership

Global Settings → Notifications provides category preferences and local-time quiet hours. Android permission, Do Not Disturb, force-stop and OEM background policies also apply. Quiet hours keep supported alerts silent; they do not resolve pending approvals.

The foreground service owns an authenticated, read/subscription-only Gateway observer independently of the WebView. OpenClaw remains canonical for approvals, sessions and cron metadata. The observer never sends model requests or grants approvals. Its private device identity is protected as described in [NATIVE-IDENTITY.md](NATIVE-IDENTITY.md).

Android alerts omit prompt text, commands, paths and credentials. Protected targets pass through the non-exported handoff Activity and a bounded one-shot token. Tapping an alert navigates to canonical conversation/approval/task state; a decision still requires an explicit in-app action. Invalid or unavailable targets must not authorize execution.

Until the remaining current-route and physical-device checks pass, open history or Activity directly if a notification does not reach the expected item. Experimental availability is distinct from full delivery acceptance.

## Historical native checkpoint — 2026-11-29

The earlier native notification scenario passed seven checks using the real Gateway and an isolated deterministic model fixture:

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
