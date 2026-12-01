# Historical glass interface checkpoint — 0.1.2

> Historical 0.1.2 report. Its version, test counts and device observations remain
> unchanged. For the current 0.2 release, use [TEST-REPORT.md](TEST-REPORT.md).

Date: 2026-11-29. This report covers the interface redesign, not acceptance of the complete product goal.

## Build and automated verification

- Frontend ESLint and production TypeScript/Vite build passed.
- 27 frontend regression tests passed with zero failures: conversation projection, login lifecycle, endpoint/model verification, and installation projection.
- Full native unit suite: **2,038 tests, zero failures/errors/skips** across the current XML results: 1,893 app tests and 145 terminal-emulator tests. detekt and ktlintCheck passed. Both debug and signed release APKs built successfully.
- An inherited shipped-bundle test was adjusted to recognize `$` in valid minified JavaScript identifiers; its experimental-tool visibility assertions remain intact.

## Actual Android integration

Device: API 36 x86_64 emulator, non-root app UID. Engine: OpenClaw 2026.10.2 / Node 24.21.0. Inference uses an explicitly isolated local deterministic server; no personal credentials or personal fallback routes are used.

`tests/androclaw/run-conversation.mjs` passed:

- Real Gateway streaming, inline command approval, and Activity approval badge.
- WebView reload restores the active run and pending approval.
- Allow once executes the real harmless `echo androclaw-fixture` command; final answer and canonical transcript persist without duplicate user messages.
- Regenerate creates a separate guarded canonical branch; Deny is respected and the original transcript remains unchanged.
- Stop aborts the owned run, with no canonical in-flight run afterward.

`tests/androclaw/run-provider-setup.mjs` passed:

- Provider selection, API-key/sign-in switching, and duplicate-tap suppression.
- Login admission drives the first wizard step; cancellation closes the pending input.
- Custom endpoint save, model discovery, and actual inference against the exact chosen fixture model.
- Changing model selection invalidates verification; retesting and completing consumer onboarding succeeds.
- This run exercised login progress and cancellation; complete personal OAuth authorization and successful cloud-model inference remain unverified.

`tests/androclaw/run-glass-ui.mjs` covers actual native Back handling, canonical memory files and installed skills, nested discard confirmation, unsaved text preservation, tab switching, theme tokens, reduced motion/transparency, history dismissal, and the real Android keyboard. Reduced transparency is checked against computed backdrop filtering. Navigation indicator alignment is checked against actual button bounds.

`tests/androclaw/run-glass-layout.mjs` passed all four destinations at 320dp and 768dp widths. No horizontal document/page overflow occurred, the dock remained in the viewport, and its buttons measured at least 56dp high. The normal emulator is approximately 411dp wide. The emulator size is restored after the test.

## Visual review and corrections

Actual APK screenshots were inspected in dark and light appearances. Corrections made during review include isolation from a legacy header class, bounded workspace icons, a stable translating dock/segmented indicator, stronger secondary-text contrast, and loading the legacy stylesheet before the product tokens. File reads that fail cannot be edited/saved; overlapping result loads and repeated mutations are guarded.

The public README gallery contains real captures of the redesigned app. No OAuth/device codes or personal content are included. Static ambient light, limited chrome blur, and transform/opacity motion avoid continuous decorative animation. No physical-device frame-rate benchmark or blanket 60fps claim is made.

## Release and limits

The signed package uses `com.androclaw.android`, version 0.1.2, versionCode 102, minimum API 24, target API 28, and ARM64/x86_64 native libraries. It uses the same release signing certificate as 0.1.1. The actual signed 0.1.2 APK installed successfully over the existing 0.1.1 release in the emulator, launched its production activity, and its welcome screen was visually inspected. This launch/update check does not prove full fresh runtime installation. See the release build information and checksums for the exact artifact.

Physical ARM64 devices, OEM background limits, completed personal OAuth, successful cloud inference, screen readers, enlarged system font settings, and the full clean/interrupted installation matrix remain unverified in this checkpoint. A 320dp layout check is not a substitute for those tests. Notifications/deep links remain experimental; encrypted backup/restore and compatibility-aware engine updates remain unfinished. Refer to DEVICE-TESTING.md and BACKLOG.md.
