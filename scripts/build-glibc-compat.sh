#!/usr/bin/env bash
# Build a glibc DSO without linking any host/bionic libc. Used only by x86_64 runtime.
set -euo pipefail
sdk_dir="${1:?Android SDK directory required}"
repo_dir="$(cd "$(dirname "$0")/.." && pwd)"
case "$(uname -s)" in
    Linux) host_tag=linux-x86_64 ;;
    Darwin) host_tag=darwin-x86_64 ;;
    *) echo "Build glibc compatibility assets on Linux or macOS." >&2; exit 1 ;;
esac
compiler="$sdk_dir/ndk/28.2.13676358/toolchains/llvm/prebuilt/$host_tag/bin/clang"
target="$repo_dir/android/app/src/main/assets/libandroclaw-x86.so"
"$compiler" --target=x86_64-linux-gnu -fuse-ld=lld -fPIC -shared -nostdlib \
    -Wl,--hash-style=both -Wl,-soname,libandroclaw-x86.so \
    "$repo_dir/android/app/src/main/native/glibc-x86-access.S" \
    "$repo_dir/android/app/src/main/native/glibc-x86-poll.c" -o "$target.tmp"
mv -f "$target.tmp" "$target"
