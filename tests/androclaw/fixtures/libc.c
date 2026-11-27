// Debug-only N-API fixture: exercise libc exports used by native OpenClaw dependencies.
#define _GNU_SOURCE
#include <node_api.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <stdio.h>

static napi_value check(napi_env env, napi_callback_info info) {
    napi_value argument, result;
    size_t count = 1, length = 0;
    char directory[4096], link_path[4096], missing[4096];
    napi_get_cb_info(env, info, &count, &argument, NULL, NULL);
    napi_get_value_string_utf8(env, argument, directory, sizeof(directory), &length);
    snprintf(link_path, sizeof(link_path), "%s/sym", directory);
    snprintf(missing, sizeof(missing), "%s/missing", directory);
    struct stat entry;
    struct stat64 wide;
    const char *failed = NULL;
    if (stat(directory, &entry) || !S_ISDIR(entry.st_mode)) failed = "stat directory";
    else if (stat64(directory, &wide) || !S_ISDIR(wide.st_mode)) failed = "stat64 directory";
    else if (lstat(link_path, &entry) || !S_ISLNK(entry.st_mode)) failed = "lstat symlink";
    else if (lstat64(link_path, &wide) || !S_ISLNK(wide.st_mode)) failed = "lstat64 symlink";
    else if (lstat(missing, &entry) != -1 || errno != ENOENT) failed = "lstat ENOENT";
    else if (stat(missing, &entry) != -1 || errno != ENOENT) failed = "stat ENOENT";
    int fd = open("/dev/null", O_RDONLY | O_CLOEXEC);
    if (fd < 0) failed = "open fixture descriptor";
    else {
        int target = fcntl(fd, F_DUPFD_CLOEXEC, 100);
        if (target < 0) failed = "reserve fixture descriptor";
        else {
            if (dup2(fd, target) != target || fcntl(target, F_GETFD) & FD_CLOEXEC) failed = "dup2 clears CLOEXEC";
            if (dup2(fd, fd) != fd || !(fcntl(fd, F_GETFD) & FD_CLOEXEC)) failed = "dup2 same descriptor";
            close(target);
        }
        close(fd);
    }
    if (dup2(-1, -1) != -1 || errno != EBADF) failed = "dup2 EBADF";
    if (failed) { napi_throw_error(env, NULL, failed); return NULL; }
    napi_get_boolean(env, true, &result);
    return result;
}

NAPI_MODULE_INIT() {
    napi_value function;
    napi_create_function(env, "check", NAPI_AUTO_LENGTH, check, NULL, &function);
    napi_set_named_property(env, exports, "check", function);
    return exports;
}
