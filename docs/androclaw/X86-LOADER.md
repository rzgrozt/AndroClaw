# x86_64 loader adaptation

The app remains unprivileged, with SELinux enforcing and the Android app seccomp policy intact. adb root was used only to observe the emulator child with a temporary ptrace diagnostic; runtime calls were made by the normal app UID (10217) through the actual native probe API.

Observed on Android API 36 x86_64:

1. The Termux automatic system-linker wrapper treats the glibc loader as a bionic executable and aborts with “Could not find a PHDR”. The app targets SDK 28, so direct execution remains permitted. EnvironmentBuilder sets TERMUX_EXEC__SYSTEM_LINKER_EXEC__MODE=disable, retaining shebang/path rewriting.
2. Direct execution from adb run-as is not equivalent to execution from the app sandbox. A native app version probe exited 159 (SIGSYS). A temporary ptrace diagnostic observed syscall 21 (access) immediately before SIGSYS.
3. The exact glibc 2.44 x86_64 loader was inspected with readelf/objdump. Its __access function starts at 0x274d0, has a 48-byte slot before the next function, and writes errors to rtld_errno at 0x3e380. REA ELF layout was attempted but unavailable because its pwntools Python provider is not configured; these are shell-tool observations, not REA Evidence.
4. The candidate translates access to faccessat (syscall 269) with AT_FDCWD (-100), preserves path/mode and kernel errno, and retains the original errno destination. No permission decision is skipped and no sandbox policy is modified.
5. The same native app probe then returned exit 0 and v24.21.0. A separate app-process filesystem fixture also passes create/read/write/access, ENOENT, chmod/EACCES, rename, symlink/readlink, unlink, and rmdir with the source-built adapter. npm --version returns 11.19.0 with exit 0. Full embedded engine tests are still required.

Original loader SHA-256:
34f2963710e5606e3598f00f16d5efb37b00d68b4d73bc45ac5ae1accc72a7f6

Adapted loader SHA-256:
6e32501f8af8a530ad7782e95c291dded9f8f6c2768f8d893380d043db43687f

The installer recognizes only these hashes, is idempotent, writes through a temporary file, verifies the whole adapted binary before atomic replacement, and refuses any unknown loader. ARM64 is untouched. Future glibc updates require a new inspection and Android app-sandbox verification.

Replacement assembly (GNU x86_64 syntax; five NOP bytes pad to the original 48-byte slot):

```asm
endbr64
mov %esi, %edx
mov %rdi, %rsi
mov $-100, %edi
mov $269, %eax
syscall
cmp $-4096, %rax
ja error
ret
error:
neg %eax
mov %eax, rtld_errno(%rip)
or $-1, %rax
ret
```

The script applies this local adaptation after downloading the signed-index-verified glibc package; no modified glibc binary is shipped in the APK or repository. glibc remains LGPL-2.1-or-later. Its corresponding upstream sources are available at https://ftp.gnu.org/gnu/glibc/glibc-2.44.tar.xz and the Termux package recipe at https://github.com/termux-pacman/glibc-packages. Preserve the package license files and this modification description. The precise source/recipe mapping must be verified before distributing any prebuilt adapted runtime.

## POSIX adapter

The loader fix alone is insufficient: tracing npm identified additional denied legacy mkdir (83) and rename (82) syscalls. The source-built DSO in `android/app/src/main/native/glibc-x86-access.S` maps access, mkdir, chmod, rename, symlink, readlink, link, unlink and rmdir to their kernel *at equivalents, preserving paths, modes, flags, and thread-local errno. It links no libc and uses the process glibc errno symbol. `scripts/build-glibc-compat.sh` builds it using the pinned Android NDK LLVM tools with a GNU target; Gradle includes it as a signed APK asset. The shim is selected only for x86_64 glibc processes. The JavaScript adaptation removes preload state before bionic children and supplies the shim for glibc children.

The successful filesystem fixture is `tests/androclaw/fixtures/filesystem.cjs`. It runs in a unique private temporary directory and never touches credentials or user workspaces. Temporary diagnostic wrappers and binaries were removed after testing. adb was returned to non-root operation; app UID, SELinux policy and seccomp were never elevated or disabled.

## Additional native dependency regression checks (2026-11-28)

Actual app-process traces exposed two further blocked legacy calls: lstat (6) in native dependencies and dup2 (33) in child startup. The adapter maps stat/stat64 and lstat/lstat64 to newfstatat with the corresponding symlink semantics, and dup2 to dup3. Its same-descriptor case uses F_GETFD to validate the descriptor while preserving FD_CLOEXEC. Unknown/invalid descriptors still fail through errno.

A separate ABI defect in the initial adapter returned a 32-bit -1 from readlink, whose return type is 64-bit ssize_t. libuv interpreted this as 4294967295 and indexed past its buffer. The common error path now returns full-width -1. Both ENOENT and EINVAL are regression cases.

Repeat on an API 36 x86_64 emulator with an installed debug APK, initialized Node runtime, visible app WebView, adb unroot, a GNU host C compiler, and Node development headers at /usr/include/node:

```bash
node tests/androclaw/run-native-fixtures.mjs
```

The harness compiles a small N-API fixture, copies it into a dedicated private debug-test directory, and invokes a fixed debug-only probe through the real APK bridge. It verifies successful/error stat variants, symlink lstat, dup2 descriptor flags and EBADF, readlink errors, filesystem operations, and child Node startup. It checks adb is non-root and removes all fixture files and its adb forwarding rule afterward. The probe and test code are absent from release builds. The native filesystem fixture passed on 2026-11-28 with Node v24.21.0. This remains distinct from full OpenClaw setup and Gateway acceptance.
