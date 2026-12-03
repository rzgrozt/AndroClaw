export const androidBoundaryHelpers = String.raw`
/* ANDROCLAW_PRIVATE_BOUNDARY_V1: Android owns the ancestors of app-private storage. */
function __androclawPrivateBoundary(directory, stat) {
  try {
    if (process.env.ANDROCLAW_ANDROID_APP !== '1' || process.env.ANDROID_ROOT !== '/system') return false;
    const state = process.env.ANDROCLAW_PRIVATE_STATE;
    const match = state?.match(/^\/data\/(?:user\/\d+|data)\/com\.androclaw\.android(?:\.debug)?\/files\/(home\/\.openclaw|\.androclaw-runtime-change\/incoming\/state)$/);
    if (!match) return false;
    const fs = process.getBuiltinModule('fs');
    if (!fs.statSync('/system/bin/app_process').isFile()) return false;
    const actual = fs.realpathSync.native(state);
    if (!/^\/data\/(?:user\/\d+|data)\/com\.androclaw\.android(?:\.debug)?\/files\/(?:home\/\.openclaw|\.androclaw-runtime-change\/incoming\/state)$/.test(actual) || !actual.endsWith('/' + match[1])) return false;
    if (directory !== actual || fs.realpathSync.native(directory) !== actual) return false;
    if (match[1] !== 'home/.openclaw') {
      if (process.env.OPENCLAW_STATE_DIR !== state) return false;
      const current = fs.lstatSync(actual, { bigint: true });
      if (process.env.ANDROCLAW_RUNTIME_STAGE_ID !== String(current.dev) + ':' + String(current.ino)) return false;
      const path = process.getBuiltinModule('path');
      for (const parent of [path.dirname(actual), path.dirname(path.dirname(actual))]) {
        if (fs.realpathSync.native(parent) !== parent) return false;
        const owned = fs.lstatSync(parent);
        if (!owned.isDirectory() || owned.isSymbolicLink() || owned.uid !== process.getuid() || (owned.mode & 0o077) !== 0) return false;
      }
    }
    const info = fs.lstatSync(actual);
    return info.isDirectory() && !info.isSymbolicLink() && info.uid === process.getuid() && (info.mode & 0o077) === 0;
  } catch { return false; }
}
function __androclawPidNamespace(read) {
  try { return read(); } catch (error) {
    if (!['ENOENT', 'EACCES', 'EPERM'].includes(error?.code)) throw error;
    const state = process.env.ANDROCLAW_PRIVATE_STATE;
    if (!state || !__androclawPrivateBoundary(process.getBuiltinModule('fs').realpathSync.native(state))) throw error;
    return 'android-app:' + process.getuid();
  }
}
`;
