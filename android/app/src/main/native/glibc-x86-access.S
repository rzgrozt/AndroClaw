/* AndroClaw, MIT. Android x86_64 application seccomp permits faccessat, not access.
 * Preserve normal kernel permission checks and per-thread errno semantics.
 * This DSO targets glibc (no Android/bionic linkage or bundled libc).
 */
.text
.globl access
.type access,@function
access:
    endbr64
    mov %esi, %edx
    mov %rdi, %rsi
    mov $-100, %edi
    mov $269, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.Lerror:
    neg %eax
    push %rax
    call __errno_location@PLT
    pop %rdx
    mov %edx, (%rax)
    or $-1, %rax
    ret
.size access, .-access
.section .note.GNU-stack,"",@progbits

/* mkdir(path, mode) -> mkdirat(AT_FDCWD, path, mode). */
.text
.globl mkdir
.type mkdir,@function
mkdir:
    endbr64
    mov %esi, %edx
    mov %rdi, %rsi
    mov $-100, %edi
    mov $258, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size mkdir, .-mkdir

/* rename(old, new) -> renameat(AT_FDCWD, old, AT_FDCWD, new). */
.globl rename
.type rename,@function
rename:
    endbr64
    mov %rsi, %r10
    mov %rdi, %rsi
    mov $-100, %edi
    mov $-100, %edx
    mov $264, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size rename, .-rename

/* POSIX filesystem names route to their equivalent *at syscalls. */
.macro path_mode name, number
.globl \name
.type \name,@function
\name:
    endbr64
    mov %esi, %edx
    mov %rdi, %rsi
    mov $-100, %edi
    mov $\number, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size \name, .-\name
.endm
path_mode chmod, 268

.macro remove_path name, flags
.globl \name
.type \name,@function
\name:
    endbr64
    mov %rdi, %rsi
    mov $-100, %edi
    mov $\flags, %edx
    mov $263, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size \name, .-\name
.endm
remove_path unlink, 0
remove_path rmdir, 512

/* libc remove() calls its hidden unlink directly, so it needs its own equivalent. */
.globl remove
.type remove,@function
remove:
    endbr64
    mov %rdi, %rsi
    mov $-100, %edi
    xor %edx, %edx
    mov $263, %eax
    syscall
    cmp $-21, %rax
    jne .Lremove_result
    mov $512, %edx
    mov $263, %eax
    syscall
.Lremove_result:
    cmp $-4095, %rax
    jae .Lerror
    ret
.size remove, .-remove

.globl readlink
.type readlink,@function
readlink:
    endbr64
    mov %rdx, %r10
    mov %rsi, %rdx
    mov %rdi, %rsi
    mov $-100, %edi
    mov $267, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size readlink, .-readlink

.globl symlink
.type symlink,@function
symlink:
    endbr64
    mov %rsi, %rdx
    mov $-100, %esi
    mov $266, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size symlink, .-symlink

.globl link
.type link,@function
link:
    endbr64
    mov %rsi, %r10
    mov %rdi, %rsi
    mov $-100, %edi
    mov $-100, %edx
    xor %r8d, %r8d
    mov $265, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size link, .-link

/* Native Node add-ons use glibc stat/lstat; Android allows newfstatat instead. */
.macro stat_path name, flags
.globl \name
.type \name,@function
\name:
    endbr64
    mov %rsi, %rdx
    mov %rdi, %rsi
    mov $-100, %edi
    mov $\flags, %r10d
    mov $262, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size \name, .-\name
.endm
stat_path stat, 0
stat_path stat64, 0
stat_path lstat, 256
stat_path lstat64, 256

/* Older native prebuilds import glibc's versioned stat ABI (x86_64 versions 0/1). */
.macro versioned_stat name, flags
.globl \name
.type \name,@function
\name:
    endbr64
    cmp $1, %edi
    ja .Lstat_version_error
    mov $-100, %edi
    mov $\flags, %r10d
    mov $262, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size \name, .-\name
.endm
versioned_stat __xstat, 0
versioned_stat __xstat64, 0
versioned_stat __lxstat, 256
versioned_stat __lxstat64, 256
.Lstat_version_error:
    mov $-22, %rax
    jmp .Lerror

.macro stat_fd name, versioned=0
.globl \name
.type \name,@function
\name:
    endbr64
.if \versioned
    cmp $1, %edi
    ja .Lstat_version_error
    mov %esi, %edi
.else
    mov %rsi, %rdx
.endif
    lea .Lempty_path(%rip), %rsi
    mov $4096, %r10d
    mov $262, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.size \name, .-\name
.endm
stat_fd fstat
stat_fd fstat64
stat_fd __fxstat, 1
stat_fd __fxstat64, 1
.section .rodata
.Lempty_path:
    .byte 0
.text

/* dup2's same-descriptor case validates the fd without changing its flags. */
.globl dup2
.type dup2,@function
dup2:
    endbr64
    cmp %edi, %esi
    je .Ldup_same
    xor %edx, %edx
    mov $292, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    ret
.Ldup_same:
    mov $1, %esi
    mov $72, %eax
    syscall
    cmp $-4095, %rax
    jae .Lerror
    mov %edi, %eax
    ret
.size dup2, .-dup2
