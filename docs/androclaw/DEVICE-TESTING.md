# Testing AndroClaw 0.2 on your phone

Version 0.2 is the published testing preview (version code 200). Record the phone model, Android version, app version and exact failing action. The signed APK was built locally; remaining cloud device acceptance was canceled at the user’s request. This is a manual checklist, not a claim that each item already passed.

## Install and prepare

1. Download `AndroClaw-0.2.apk` from the [0.2 release](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2).
2. Allow installation from your browser or file manager when Android asks. Install and open **AndroClaw**.
3. Keep at least 2 GB of free storage available and use a reliable network for the first setup. The app downloads its private runtime; the APK alone does not contain the complete engine.
4. Follow Welcome → automatic preparation → provider connection → personalization. Normal setup should not require a terminal or a separate Termux app.
5. Choose a provider, then a sign-in method or API key. After saving credentials, choose a model and select **Use model and test**. Continue only after that exact model answers successfully. Connect a provider you are authorized to use. Subscription OAuth availability follows the options advertised by OpenClaw. API access and any free-tier limits are controlled by the provider.
6. Allow Android notifications if you want to test experimental alerts. Start with default battery settings; review **Settings → Runtime & background** if Android interrupts background work.

The release package is `com.androclaw.android`. Developer debug builds use `com.androclaw.android.debug`; these are separate applications and do not share conversations or provider credentials.

## Core checklist

- [ ] The welcome screen renders correctly; installation shows real component stages and measured download progress. Try Pause/Resume when available.
- [ ] A provider is tested successfully before the app says it is connected. Changing the model requires a new test. Try cancelling sign-in and starting it again; repeated taps should not create duplicate attempts.
- [ ] A short message produces a streaming reply.
- [ ] Markdown, lists, and code blocks are readable; Copy and Share work.
- [ ] Select a model before the first message; create, switch, rename and delete a conversation. Confirm errors are visible and the canonical history refreshes.
- [ ] Background and reopen the app; sent conversation history remains present.
- [ ] Stop a running response; use Retry/Regenerate after the turn has finished.
- [ ] Select a text file and a photo; verify the preview, remove an attachment, and send one.
- [ ] Switch conversations with unsent text/files; each draft stays with its conversation.
- [ ] Try dictation, then cancel. The draft should remain and nothing should send automatically.
- [ ] Review and edit assistant identity or a memory file in Mind.
- [ ] Confirm light, dark, and system themes; check the keyboard and scrolling.
- [ ] In Settings → Appearance, try Reduce motion and Reduce transparency. Relaunch and confirm the preferences persist.
- [ ] Type unsent text and choose a model, visit all four destinations and global Settings, then recreate/reopen the UI; text/model should remain. Confirm lost attachments require reselection.
- [ ] In Mind, create/configure an assistant, open its memory/workspace and start a guarded conversation.
- [ ] Read actual heartbeat and consolidation configuration/diary; enabled configuration must not imply current execution.
- [ ] Browse Workspace folders/previews and inspect actual skill/channel/browser availability.
- [ ] Rotate the phone and test narrow/large layouts, enlarged text and keyboard focus without clipped controls.
- [ ] Open a sheet and press Android Back; the sheet should close first. Edit a memory file, press Back, then cancel the discard confirmation; the edited draft should remain.
- [ ] Check text, navigation, and tap targets at your normal Android display/font size. Report clipped or overlapping controls.

Use a harmless request if you test tools. Review every approval. Opening a notification must never approve a command by itself. A cloud provider may charge for model requests.

## Background and schedules

- [ ] Send a request, press Home, and reopen the app after a minute.
- [ ] Repeat with the screen off. Check actual runtime status afterward.
- [ ] Create a one-time schedule in Activity and inspect its stored result after it runs.
- [ ] Test an experimental approval/reply notification and tap it. Check which screen opens.
- [ ] Try notification category switches and quiet hours. Quiet hours should keep alerts silent, not remove pending approvals from Activity.
- [ ] Optionally enable **Start after restart**, reboot, unlock, and check recovery.
- [ ] Change networks and briefly lose connectivity; inspect recovery and any provider error.

Force-stop deliberately stops an Android application. Doze and manufacturer battery controls can delay or stop background work. This release does not promise uninterrupted execution under those conditions.

## Known limitations in 0.2

- Notifications and their grouped-alert/deep-link behavior are experimental; their complete emulator scenario has not passed. Use conversation history and Activity when a tap does not open the expected item.
- Successful speech recognition, real-model image understanding, personal OAuth, ARM64 phone setup, and OEM background behavior still need physical-device verification. Earlier emulator conversation tests used an isolated deterministic model server.
- Bounded unsent text/model/delivery metadata survives WebView recreation and process death. Attachment bytes and filenames do not persist; attachments require reselection.
- Retry creates a separate OpenClaw conversation branch. Files not returned by the engine must be selected again before resending.
- Assistant create/configure/guarded handoff, skill eligibility/preferences/declared dependency controls and read-only consolidation status/diary are implemented. The local browser still requires a working executable.
- Native encrypted backup/import flows are implemented, but complete live-engine round-trip acceptance is unfinished. Engine updates/migrations remain separately gated. Keep independent copies of important data.
- The engine can report a committed session deletion with a pending SQLite transcript export; this release does not fix that backend limitation.
- The selected runtime remains OpenClaw 2026.10.2 / Node 24.21.0. A newer engine candidate has not passed Android migration/admission checks. Do not manually update the embedded engine during initial testing.

## Report a problem

Open a [bug report](https://github.com/rzgrozt/AndroClaw/issues/new?template=bug_report.yml) with:

- Phone model, Android version, AndroClaw version, and provider/model name.
- The screen/action, steps to reproduce, expected behavior, and actual behavior.
- Whether the screen was off, a network changed, or battery restrictions were enabled.
- A redacted screenshot when useful.

Never post API keys, OAuth/device codes, Gateway tokens, personal prompts, full configurations, or private backups. Review diagnostic output before sharing it.
