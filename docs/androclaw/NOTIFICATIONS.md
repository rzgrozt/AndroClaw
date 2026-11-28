# Experimental Android notifications

This is the 0.1 testing checkpoint, not full notification acceptance.

The foreground service owns a native authenticated Gateway observer independently of the WebView. It reads canonical approval, session, and cron metadata, restores pending information on reconnect, and projects supported events into generic Android notifications. It never sends model requests or resolves approvals. Its fixed RPC allow-list contains only reads and subscriptions.

The selected engine grants no useful scopes to an unsigned backend connection. A signed device identity is therefore required. Cross-session approval visibility additionally needs the owner's administrative scope in this engine; the observer verifies the granted scopes before reporting a connected state. The key is protected as described in [NATIVE-IDENTITY.md](NATIVE-IDENTITY.md).

Notifications omit message text, commands, paths, and credentials. They use private visibility, bounded hashed delivery receipts, category preferences, and local-time quiet hours. Quiet hours preserve alerts silently. They do not create another task scheduler, memory database, or conversation store.

Notification targets pass through a non-exported Activity and a bounded one-shot launch token before reaching the exported main Activity. Taps navigate to canonical state; approval decisions still require an explicit action inside the app. The implementation follows the official OpenClaw Android protected-handoff pattern; its MIT license is retained in APK assets.

## Evidence and limits

- Six notification policy/routing unit tests have passed, covering quiet-hour boundaries, category switches, expired approval suppression, generic metadata, silent heartbeat filtering, and one-shot route tokens.
- Actual approval posting while the debug app was backgrounded and the screen off was observed on API 36 x86_64. An earlier run also verified opening the exact approval and cancelling its alert after an explicit Deny.
- Reply alerts have been observed. The complete scenario remains failing around notification-shade grouping/selection and reply-target verification. Current results do not prove reliable grouped-alert navigation.
- Scheduled-result, discovery, critical-failure, quiet-hours delivery, Activity-destroyed operation, and OEM/physical-device notification acceptance remain unverified.

The 0.1 UI labels notifications experimental. Use Assistant history and Activity directly when a tap does not open the expected item. Remaining work belongs to the ongoing product backlog.
