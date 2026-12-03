#!/usr/bin/env bash
# ANDROCLAW_UPDATE_POLICY: the APK owns admission of runtime changes.
case "${1:-}" in
    --update|--install)
        echo 'AndroClaw runtime changes require a compatible app release.' >&2
        echo 'Open Settings > App & engine updates. Your runtime and data were not changed.' >&2
        exit 78
        ;;
esac
if [ -z "${PREFIX:-}" ] || [ ! -f "$PREFIX/bin/oa-legacy" ]; then
    echo 'The optional terminal helper is unavailable. Use AndroClaw Settings.' >&2
    exit 1
fi
exec bash "$PREFIX/bin/oa-legacy" "$@"
