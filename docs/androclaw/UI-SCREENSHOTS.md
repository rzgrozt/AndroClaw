# 0.2 UI screenshots

Actual Android emulator captures from source `f97e794`,
[cloud run 46612045166](https://github.com/rzgrozt/AndroClaw/actions/runs/46612045166).
These show the application UI before the 0.2 version bump, using a debug APK
and an isolated deterministic provider/workspace. They are not captures of a
new signed-0.2 device acceptance run; the source provenance is retained.

<p>
  <img src="readme/ui-refactor/assistant-dark.png" alt="Assistant in dark appearance with the four-destination dock and global Settings" width="31%">
  <img src="readme/ui-refactor/activity-dark.png" alt="Activity with canonical pending work and schedules" width="31%">
  <img src="readme/ui-refactor/mind-dark.png" alt="Mind with canonical memory files and status disclosures" width="31%">
</p>

<p>
  <img src="readme/ui-refactor/workspace-light.png" alt="Narrow Workspace in light appearance with actual scoped file content" width="31%">
  <img src="readme/ui-refactor/settings-light.png" alt="Global Settings in light appearance" width="31%">
  <img src="readme/ui-refactor/schedule-sheet.png" alt="Explicit schedule creation sheet on the Android device" width="31%">
</p>

All images retain their original PNG bytes. Dimensions, checksums and artifact
filenames are recorded in [PROVENANCE.json](readme/ui-refactor/PROVENANCE.json).
The complete run failed test/cleanup assumptions described in the
[verification report](UI-TEST-REPORT.md); these images are rendering evidence,
not a claim that every acceptance gate passed. The application UI is the same in the later test-only checkpoint; the release
subsequently changes version metadata and includes its generated web assets.

Representative visual review inspected light Assistant, narrow Workspace before
and after its header refinement, and the schedule sheet used to diagnose Back.
No broad repeated image sweep was performed. Native interaction/layout results
remain separate from image review.
