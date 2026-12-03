# AndroClaw backlog after 0.2

Updated 2026-12-04. [0.2 is published](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2) from `55c9321`, with a signed APK and the existing release identity. This is the current backlog, not the earlier implementation progress diary.

## Delivered in 0.2

- [x] Assistant, Activity, Mind and Workspace, global Settings and adaptive dock/rail/history.
- [x] Feature controllers/services, typed nested routes, page activity and scoped overlays.
- [x] Searchable models/history, safe Markdown/code, observed tool details and guarded conversation actions.
- [x] Bounded text/model/delivery draft persistence across recreation; explicit attachment reselection.
- [x] Canonical schedule creation/editing, recurrence/timezones, pause/resume/run controls and recorded results.
- [x] Canonical memory/identity editing, assistant create/configure/guarded handoff, heartbeat and read-only consolidation configuration/diary.
- [x] Scoped Workspace files/previews, skill preferences/declared dependency controls, channel-account and browser state.
- [x] Dev-only showcase, broad browser/protocol tests, current architecture/design docs and actual screenshot provenance.
- [x] Local signed 0.2 APK, release checksums/certificate/build information and publication.

Implementation does not imply that every device/provider path is accepted. The [verification report](TEST-REPORT.md) separates actual results and canceled gates.

## Remaining acceptance

- [ ] Complete the corrected Android landscape viewport/rail check when device testing is requested again.
- [ ] Complete the corrected grouped-notification, reply/task target and cold-handoff suite on the current UI.
- [ ] Complete provider cancellation/removal checks against redacted canonical credential state.
- [ ] Verify the signed 0.2 APK's interactions on physical ARM64/OEM devices, including font scaling and TalkBack.
- [ ] Verify personal OAuth/cloud inference, successful speech recognition and actual model vision with authorized accounts/services.
- [ ] Extend background/network/reboot/Doze acceptance across supported devices.

The last corrected cloud Android run was canceled at the user's request. These items are not an active background job or a claim that the release failed to publish.

## Separate runtime/platform work

- [x] Identify the unadapted direct hard-link archive publisher and implement a pinned, app-scoped native no-replace adaptation.
- [ ] Accept the archive adaptation on Android and verify pending-publication recovery; host tests do not prove device execution.
- [x] Delegate native export to canonical engine SQLite snapshots and verify the host snapshot/restore contract.
- [ ] Accept a complete encrypted backup/export/import/live-engine restore round trip; native flows are implemented but not fully accepted.
- [ ] Admit engine update/migration/rollback only after compatibility tests. The selected runtime remains OpenClaw 2026.10.2 / Node 24.21.0.
- [ ] Establish a working local browser executable before claiming agent-browser operation on Android.
- [ ] Admit additional binary transfer or plugin-owned configuration/authentication UIs only through supported contracts.

See [capability boundaries](UI-CAPABILITIES.md), [backup design](BACKUP-DESIGN.md) and [engine maintenance](MAINTENANCE.md). The earlier milestone checkboxes, task-specific execution preferences and percentage estimates are retained only in the [historical backlog](history/BACKLOG-2026-11.md).

## Main-app delivery track (2026-12-02)

The user explicitly deferred the Compose UI migration to a separate task. It is
preserved on `codex/compose-native-parity` in `/home/ruzgar/AndroClaw`; native UI
parity is not a gate for this delivery. Main-app work continues on
`codex/main-app-completion` in `/home/ruzgar/AndroClaw-main` from the published
0.2 app, retaining its current React design.

- [x] Bring the verified canonical chat skill/tool/plugin picker into the main-app track.
- [x] Add supported plugin discovery, source/capability review, lifecycle operations and scoped credential configuration.
- [x] Implement the admitted MCP connector browser wizard and a narrowly scoped APK callback-origin adapter; real Android/account acceptance remains pending.
- [x] Implement scoped, exclusive transcript archive publication using the engine's existing native filesystem API.
- [ ] Complete Android archive/repair acceptance when device checks resume.
- [x] Add project app-release checks, explicit preview selection, installed runtime policy reporting and a guard against the unadmitted legacy updater; lightweight contracts verified, native acceptance pending.
- [x] Implement identity-bound runtime/state/workspace replacement and native startup recovery; new native tests remain unexecuted.
- [x] Prepare policy-verified Node/engine candidates privately and verify the actual host installation/adapter/relocation journey; native caller acceptance remains pending.
- [x] Wire candidate preparation, isolated state migration, launcher finalization, installed health validation and explicit update/paired-rollback controls; host migration verified, native acceptance pending.
- [ ] Finish encrypted backup/restore and compatibility-aware engine migration/rollback acceptance.
- [ ] Resolve browser executable availability and document remaining provider/device limitations.
- [x] Produce a signed 0.3 device-testing APK from GitHub compilation; verify its existing signing identity, package/version and payload provenance.
- [ ] Complete physical-device/provider and Android runtime acceptance for the new features; final accepted delivery remains pending.

Android builds and device checks remain explicitly opt-in at the user's request.
Lightweight protocol/frontend checks stay on GitHub Actions. No local Android
build/test substitute is run.

### Plugin management checkpoint

The current React app includes Workspace → Plugins and a Settings shortcut.
[Run 46962942538](https://github.com/rzgrozt/AndroClaw/actions/runs/46962942538)
passed on `8374a23`: 18 plugin protocol tests, the product suite, lint/build and
browser journeys including plugin controls at 320px. Registry metadata is
correctly treated as partial; it never produces a fabricated full-capability
consent token. See [PLUGINS.md](PLUGINS.md) for policy and credential boundaries.
Actual registry installation/account authentication and Android acceptance are
not claimed by these isolated fixtures.
