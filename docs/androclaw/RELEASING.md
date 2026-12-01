# Release maintenance

AndroClaw releases are signed APKs published to `rzgrozt/AndroClaw`. A release is an app update; it does not admit a new OpenClaw runtime version. Follow [MAINTENANCE.md](MAINTENANCE.md) for engine compatibility work.

## Local signing

Use JDK 21, Node 24, Android SDK 36, and NDK `28.2.13676358`. Install frontend dependencies with `npm ci` in `android/www`.

Keep the release keystore and its passwords outside the checkout. Back them up securely: subsequent APK updates must use the same signing identity. Losing it prevents normal in-place updates for existing installations.

Add these local values to ignored `android/local.properties` (replace every placeholder):

```properties
sdk.dir=/absolute/path/to/android-sdk
RELEASE_STORE_FILE=/absolute/private/path/androclaw-release.jks
RELEASE_STORE_PASSWORD=YOUR_PRIVATE_PASSWORD
RELEASE_KEY_ALIAS=androclaw
RELEASE_KEY_PASSWORD=YOUR_PRIVATE_PASSWORD
```

Do not commit, upload, print in diagnostics, or attach this file or the private keystore. Normal release builds fail when the signing configuration is missing. CI has no production signing credentials.

The manually dispatched `Android release artifact` workflow builds an unsigned
release APK with `-PunsignedCiRelease=true`; the exception is admitted only when
`GITHUB_ACTIONS=true`. It starts no emulator. Download the artifact and sign it
locally with the existing release identity, then compare the public certificate
against the preceding release before publication. Compilation stays on GitHub
Actions and signing credentials remain local.

## Prepare and verify

1. Update `versionName` and monotonically increase `versionCode` in `android/app/build.gradle.kts`.
2. Finish feature commits; update the test report, known limits, screenshots, and manual device checklist.
3. Run frontend lint and `node --test tests/androclaw/conversation.test.mjs` from the repository root (frontend lint runs inside `android/www`).
4. Run `./gradlew ktlintFormat` in `android`, then `./gradlew detekt ktlintCheck testDebugUnitTest assembleRelease`.
5. Verify `app/build/outputs/apk/release/app-release.apk` with SDK `apksigner verify --verbose --print-certs`. Confirm package `com.androclaw.android`, version, minimum API, native ABIs, and absence of the debuggable flag with `aapt dump badging`.
6. Install the actual signed release APK in an emulator/device and launch it. Record the scope honestly; a launch check does not prove first-run downloads, provider authentication, or physical-device operation.
7. Put the APK, SHA-256 checksums, public signing-certificate fingerprint, and build information in `output/vVERSION/`. This directory is ignored by Git. Never copy signing credentials into it.

## Publish

Push only the reviewed source branch and the intended release tag. Do not push inherited upstream tags. Create a GitHub pre-release for unverified device-testing checkpoints. Upload the named APK and its public verification files, with notes describing install steps, implemented features, actual test results, and remaining limits.

After publication, check the repository default branch, README links/images, release metadata, downloadable APK, and checksum against the local artifact. Keep the APK and signing identity for update compatibility.

The APK signature is the Android update identity. The inherited upstream runtime manifest signatures are a separate trust mechanism; do not replace their pinned source or verification keys simply because the Android app now has its own repository.
