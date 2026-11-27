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
    mov $-1, %eax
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
