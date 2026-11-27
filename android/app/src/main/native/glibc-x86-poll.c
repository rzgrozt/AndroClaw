/* AndroClaw, MIT. Preserve poll semantics through glibc's cancellable ppoll. */
struct pollfd;
struct timespec { long tv_sec; long tv_nsec; };
extern int ppoll(struct pollfd *, unsigned long, const struct timespec *, const void *);

int poll(struct pollfd *descriptors, unsigned long count, int timeout_ms) {
    if (timeout_ms < 0) return ppoll(descriptors, count, (void *)0, (void *)0);
    struct timespec timeout = {
        .tv_sec = timeout_ms / 1000,
        .tv_nsec = (timeout_ms % 1000) * 1000000L,
    };
    return ppoll(descriptors, count, &timeout, (void *)0);
}
