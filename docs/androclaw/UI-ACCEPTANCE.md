# UI transformation acceptance audit

This audit preserves the original transformation brief and the later UI-only
scope restriction. Implementation, verified behavior and environmental limits
are separate. Source-bound results are in [UI-TEST-REPORT.md](UI-TEST-REPORT.md).

## Requirement coverage

| Requirement | Implementation and evidence | Remaining acceptance |
| --- | --- | --- |
| Existing technology, data and security boundaries | Kotlin/runtime implementation is unchanged from initial `367119c`; a later minimal manifest edit removes the inherited portrait lock. React/Vite, official Gateway transport, existing native identity and canonical engine resources remain. Native regression: 2,094 passing tests at `ea538bd`. | Current-source Android journeys require a new checkpoint after assistant-refresh/orientation corrections. Production signing and physical-device migration need existing signing material/hardware. |
| Feature architecture and explicit ownership | Feature controllers/services, typed navigation, page activity, bounded drafts and shared mutation ownership are documented in [UI-ARCHITECTURE.md](UI-ARCHITECTURE.md). | Final source review and Android acceptance. |
| Four destinations and global Settings | Actual shell supports nested hash routes, validated targets, dock/rail, persistent history, overlays and native Back. Browser checks cover route changes and overlay visibility. Earlier canonical Android Settings/Back checks passed. | Current-source keyboard, Back and landscape results. |
| Coherent reusable design system | Semantic tokens, shared controls/materials, Radix dialogs, Motion, both themes, rem typography and reduced preferences; [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). Narrow/enlarged-text browser checks pass. | Targeted actual-image review; full TalkBack/OEM acceptance is not claimed. |
| Assistant and execution presentation | Canonical sessions/chat, model selection, history, contextual actions, safe Markdown/code, attachments, drafts, genuine tools/results and guarded decisions. Browser checks pass; earlier Android input/model/draft/lifecycle checks pass. | Strict current-source ordinary and restored command execution. Both ordinary and restored real tool execution passed at `ea538bd`; the earlier failure did not reproduce. |
| Activity and scheduling | Canonical recurrence/timezone create/edit/pause/run/results, approvals, recorded completions and visit-only events. Browser and earlier eleven-check canonical UI journey pass. | Current-source Android results; no invented persistent general execution history. |
| Mind and specialized assistants | Canonical memory/identity read/edit/search/export, unsaved protection, agent create/configure/handoff, real heartbeat event and acknowledged controls. Browser checks pass. | Latest actual agent mutation and heartbeat read checks. Actual discovery established consolidation status/diary APIs; their new read-only Mind view awaits cloud verification. |
| Workspace, outputs and capabilities | Scoped file explorer/previews, actual skill eligibility/preferences/declared installers, channel/account state and local browser status. [UI-CAPABILITIES.md](UI-CAPABILITIES.md) identifies exact API limits. | Current-source actual reads/mutations. Browser executable is absent on the cloud device. Binary transfer, generic integration credentials and generated HTML execution are not admitted through a new backend contract. |
| Settings, onboarding and providers | Existing native setup/authentication/model verification/runtime/storage/backup mechanisms retained through feature controllers and common shell. Fresh cloud installation/provider verification passed at previous checkpoints. | Current-source fresh installation; added existing notification and provider-removal journeys await a later test-only checkpoint. Personal OAuth/inference are not inferred from mock credentials. |
| Responsive/accessibility and performance | Narrow/tablet layouts, 150% CSS text, 44px target checks, long transcripts, lifecycle recovery and measured browser timings recorded separately. Resources pause while hidden; caches/events/drafts are bounded. | Current Android landscape/keyboard confirmation and selected screenshots. No blanket accessibility or device-performance certification. |
| Broad cloud verification | All automated build/test/browser/emulator work runs on GitHub Actions. Latest frontend/browser/native/APK jobs pass; no local build/emulator is used. | Android job failed assistant-card refresh and landscape checks; corrections await the next run. Existing strict failures remain failures. |

## Deliverable coverage

| Requested deliverable | Location / status |
| --- | --- |
| Transformed source, feature experiences, architecture and navigation | Development branch `codex/androclaw`; implementation is in place, final acceptance pending. |
| Reusable design system | Shared React primitives and `android/www/src/styles/design/`; design-system document above. |
| Functioning development showcase | `android/www/showcase.html`, development fixtures and [UI-DEVELOPMENT.md](UI-DEVELOPMENT.md); broad browser journeys pass; production isolation checked. |
| Installable APK | GitHub Actions debug artifact; current downloaded checksum/provenance in `output/ui-refactor/ea538bd/`. Final accepted-source artifact pending. |
| Signed release APK when continuity is available | Existing release identity is preserved. Authorized production signing material is unavailable to CI; debug signing is identified explicitly. |
| Actual major-destination screenshots | Cloud Android artifacts; final representative selection and README presentation pending. |
| Architecture/design documentation | [UI-ARCHITECTURE.md](UI-ARCHITECTURE.md), [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md). |
| Capability inventory and genuine limitations | [UI-CAPABILITIES.md](UI-CAPABILITIES.md). |
| Verification report and evidence | [UI-TEST-REPORT.md](UI-TEST-REPORT.md), `evidence/`; current device results and final presentation pending. |
| Meaningful Git history | Atomic source/test/document commits on the development branch; no history rewrite or release publication. |

The goal remains active. This audit is not a completion declaration and does not
turn an unverified or blocked requirement into a passing result.
