# UI transformation acceptance audit

This audit preserves the original transformation brief and the later UI-only
scope restriction. Implementation, verified behavior and environmental limits
are separate. Source-bound results are in [UI-TEST-REPORT.md](UI-TEST-REPORT.md).

## Requirement coverage

| Requirement | Implementation and evidence | Remaining acceptance |
| --- | --- | --- |
| Existing technology, data and security boundaries | Kotlin/runtime implementation is unchanged from initial `367119c`; a later minimal manifest edit removes the inherited portrait lock. React/Vite, official Gateway transport, existing native identity and canonical engine resources remain. Native regression: 2,094 passing tests at `f97e794`. | Core Android journeys pass. The corrected landscape/notification/provider harness awaits its device checkpoint. Production signing and physical-device migration need existing signing material/hardware. |
| Feature architecture and explicit ownership | Feature controllers/services, typed navigation, page activity, bounded drafts and shared mutation ownership are documented in [UI-ARCHITECTURE.md](UI-ARCHITECTURE.md). | Final device gate and report reconciliation. The Android source tree is identical at `f97e794` and the later test-only checkpoint. |
| Four destinations and global Settings | Actual shell supports nested hash routes, validated targets, dock/rail, persistent history, overlays and native Back. Browser checks cover route changes and overlay visibility. Actual `f97e794` Settings/Back/keyboard checks pass. | Strict landscape viewport/rail acceptance remains pending after physical-display calibration. |
| Coherent reusable design system | Semantic tokens, shared controls/materials, Radix dialogs, Motion, both themes, rem typography and reduced preferences; [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). Narrow/enlarged-text browser checks pass. | Representative actual-image review is complete; full TalkBack/OEM acceptance is not claimed. |
| Assistant and execution presentation | Canonical sessions/chat, model selection, history, contextual actions, safe Markdown/code, attachments, drafts, genuine tools/results and guarded decisions. Browser checks and actual `f97e794` input/model/draft/lifecycle checks pass. | Both ordinary and restored real tool execution pass at `f97e794`; the earlier approval failure did not reproduce. Engine transcript-archive cleanup errors remain separately documented. |
| Activity and scheduling | Canonical recurrence/timezone create/edit/pause/run/results, approvals, recorded completions and visit-only events. Browser and actual `f97e794` recurrence/create/pause/edit/deep-link checks pass. | Current scheduled-result notification coverage awaits the corrected harness; no invented persistent general execution history. |
| Mind and specialized assistants | Canonical memory/identity read/edit/search/export, unsaved protection, agent create/configure/handoff, real heartbeat event and acknowledged controls. Consolidation configuration/diary reads and actual agent create/configure/guarded handoff pass at `f97e794`. | No memory-maintenance mutation or invented running state is introduced. Isolated fixture cleanup can hit the unchanged engine archive-export limitation. |
| Workspace, outputs and capabilities | Scoped file explorer/previews, actual skill eligibility/preferences/declared installers, channel/account state and local browser status. [UI-CAPABILITIES.md](UI-CAPABILITIES.md) identifies exact API limits. | Current files/skills reads and preference mutations pass. Later channel/browser inventory checks must finish after fixture cleanup is moved out of their path. Browser executable was absent on the preceding cloud device. Binary transfer, generic integration credentials and generated HTML execution are not admitted through a new backend contract. |
| Settings, onboarding and providers | Existing native setup/authentication/model verification/runtime/storage/backup mechanisms retained through feature controllers and common shell. Fresh cloud installation and actual exact-model fixture verification pass at `f97e794`. | Actual approval notification delivery/tap/Deny pass. Complete notification and credential removal acceptance await the corrected test-only checkpoint. Personal OAuth/inference are not inferred from mock credentials. |
| Responsive/accessibility and performance | Narrow/tablet layouts, 150% CSS text, 44px target checks, long transcripts, lifecycle recovery and measured browser timings recorded separately. Resources pause while hidden; caches/events/drafts are bounded. | Actual keyboard/Back and selected screenshots are verified. Landscape viewport/rail confirmation remains pending. No blanket accessibility or device-performance certification. |
| Broad cloud verification | All automated build/test/browser/emulator work runs on GitHub Actions. Latest frontend/browser/native/APK jobs pass; no local build/emulator is used. | The corrected suite at `2f8a3a2` in run `46617394616` was canceled at the user’s request; remaining device acceptance is waived for release 0.2, not passed. Prior failures remain recorded, including the engine cleanup limitation. Existing strict failures remain failures. |

## Deliverable coverage

| Requested deliverable | Location / status |
| --- | --- |
| Transformed source, feature experiences, architecture and navigation | Development branch `codex/androclaw`; implementation is in place, final acceptance pending. |
| Reusable design system | Shared React primitives and `android/www/src/styles/design/`; design-system document above. |
| Functioning development showcase | `android/www/showcase.html`, development fixtures and [UI-DEVELOPMENT.md](UI-DEVELOPMENT.md); broad browser journeys pass; production isolation checked. |
| Installable APK | GitHub Actions debug artifact; current downloaded checksum/provenance in `output/ui-refactor/f97e794/`. Final accepted-source artifact pending. |
| Signed release APK when continuity is available | Existing release identity is preserved. Authorized production signing material is unavailable to CI; debug signing is identified explicitly. |
| Actual major-destination screenshots | Six original cloud Android PNGs, checksums and README preview are delivered in [UI-SCREENSHOTS.md](UI-SCREENSHOTS.md). |
| Architecture/design documentation | [UI-ARCHITECTURE.md](UI-ARCHITECTURE.md), [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). |
| Capability inventory and genuine limitations | [UI-CAPABILITIES.md](UI-CAPABILITIES.md). |
| Verification report and evidence | [UI-TEST-REPORT.md](UI-TEST-REPORT.md), `evidence/`; source-bound device results are retained; final corrected-harness reconciliation is pending. |
| Meaningful Git history | Atomic source/test/document commits on the development branch; no history rewrite or release publication. |

The user authorized release 0.2 without waiting for the remaining device gate.
Unfinished acceptance remains explicitly unverified; publication does not turn
an unverified or blocked requirement into a passing result.
