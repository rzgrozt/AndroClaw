# Inherited script release-manifest tools

This directory describes the OpenPGP trust format for inherited CLI/runtime script archives. **It is separate from the AndroClaw 0.2 APK release**, whose assets use Android APK signing, SHA-256 checksums and the existing app update certificate. For the app, use [release maintenance](../docs/androclaw/RELEASING.md) and [0.2 release notes](../docs/androclaw/RELEASE-0.2.md).

## Script archive format

| File | Purpose |
| --- | --- |
| `RELEASE.manifest` | SHA-256 entries for the script release tree, excluding `android/` |
| `RELEASE.manifest.sig` | Detached OpenPGP signature of that manifest |
| `release/oa-release.gpg` | Inherited public keyring with primary/signing keys |

A script archive is not authenticated merely because it includes these files. Obtain trusted OpenPGP fingerprints independently from the upstream maintainer's release channel, and compare them before trusting the archive's keyring. The APK certificate fingerprint is a different identity and cannot substitute for that comparison.

## Verify an actual signed script archive

Extract the selected signed script release into `tree/`. Start with the system verifier and an independently trusted fingerprint, not a verifier supplied by an unauthenticated archive:

```sh
gpg --show-keys --with-subkey-fingerprint tree/release/oa-release.gpg
gpgv --keyring ./tree/release/oa-release.gpg ./tree/RELEASE.manifest.sig ./tree/RELEASE.manifest
rg '  release/release-verify.sh$' tree/RELEASE.manifest
sha256sum tree/release/release-verify.sh
bash tree/release/release-verify.sh --tree tree
```

Check the fingerprint first, then the signature, then the verifier digest, before running that verifier. A Git checkout is not the signed archive tree. Missing signatures, mismatched files or unknown keys are failures, not reasons to bypass verification.

`release-verify.sh` requires `gpgv` and `sha256sum` (or `shasum`). Its checks cover grammar, filenames, permissions, links, file set, hashes and version. Exit 0 means verification succeeded; exit 2 means verification could not run. Inspect its failure class rather than assuming authenticity from a successful download.

## Maintainer tools and boundaries

- `release-manifest.sh` writes a manifest for an unpacked script tree.
- `release-verify.sh` checks the tree and detached signature.
- `oa-release.gpg` retains the inherited key material; do not replace pinned runtime keys to create an Android app release.

A valid script-tree signature does not authenticate every external npm, Node or Termux artifact that the scripts install. Those artifacts have their own admission and verification boundaries. See [README.upstream.md](../README.upstream.md) for the inherited CLI context and [engine maintenance](../docs/androclaw/MAINTENANCE.md) for the app's selected runtime.
