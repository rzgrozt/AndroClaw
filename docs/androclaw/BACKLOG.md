# AndroClaw backlog after 0.2

Updated 2026-12-01. [0.2 is published](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2) from `55c9321`, with a signed APK and the existing release identity. This is the current backlog, not the earlier implementation progress diary.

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

- [ ] Investigate the engine's committed-deletion/pending SQLite transcript-export error without weakening storage boundaries.
- [ ] Accept a complete encrypted backup/export/import/live-engine restore round trip; native flows are implemented but not fully accepted.
- [ ] Admit engine update/migration/rollback only after compatibility tests. The selected runtime remains OpenClaw 2026.10.2 / Node 24.21.0.
- [ ] Establish a working local browser executable before claiming agent-browser operation on Android.
- [ ] Admit additional binary transfer or plugin-owned configuration/authentication UIs only through supported contracts.

See [capability boundaries](UI-CAPABILITIES.md), [backup design](BACKUP-DESIGN.md) and [engine maintenance](MAINTENANCE.md). The earlier milestone checkboxes, task-specific execution preferences and percentage estimates are retained only in the [historical backlog](history/BACKLOG-2026-11.md).

## Native migration and capability discovery (2026-12-02)

- [x] Preserve the existing Compose migration and frozen 0.2 design reference in Git.
- [x] Implement canonical chat discovery in the current interface and native Compose checkpoint: commands, skills, plugin metadata and session tools. See [CHAT-CAPABILITIES.md](CHAT-CAPABILITIES.md).
- [ ] Complete the remaining native Assistant controls and port the other destinations, Settings, onboarding and providers before switching production away from React.
- [ ] Complete managed plugin installation/configuration/authentication surfaces where the admitted engine exposes supported contracts. Chat discovery does not claim plugin lifecycle management.
- [ ] Run native compilation, JVM and component/device acceptance when Android checks are resumed. These are now explicitly opt-in; no local substitute is run.
- [ ] Run the existing runtime, backup/update and final signed-candidate acceptance gates.
