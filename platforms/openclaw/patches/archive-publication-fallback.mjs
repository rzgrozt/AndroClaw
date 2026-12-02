// Inline adaptation for the inspected 2026.10.2 publisher, not a general filesystem override.
export const archivePublicationFallback = String.raw`
function __androclawArchiveBoundary(directory) {
  try {
    const fs = process.getBuiltinModule('fs');
    const path = process.getBuiltinModule('path');
    const state = fs.realpathSync.native(process.env.ANDROCLAW_PRIVATE_STATE || '');
    if (!__androclawPrivateBoundary(state)) return false;
    const actual = fs.realpathSync.native(directory);
    const relative = path.relative(state, actual);
    return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
  } catch { return false; }
}
async function __androclawPublishArchive(error, temporary, destination, directory) {
  if (error?.code !== 'EACCES' || !__androclawArchiveBoundary(directory)) throw error;
  // The canonical SQLite blob and the original durable temporary remain intact.
  // NativeStagedFile.publish(overwrite:false) uses renameNoReplace, never a partial copy or overwriting rename.
  const stage = await __androclawStageArchiveFile({ directory, content: fs.readFileSync(temporary), mode: 0o600 });
  let collision = false;
  try {
    await stage.assertCurrent();
    const receipt = stage.receipt;
    const fd = fs.openSync(path.join(receipt.directory.realPath, receipt.temporaryBasename), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const identity = fs.fstatSync(fd, { bigint: true });
      if (!identity.isFile() || identity.dev !== receipt.identity.dev || identity.ino !== receipt.identity.ino) {
        throw Object.assign(new Error('Archive staging identity changed'), { code: 'EIO' });
      }
      fs.fsyncSync(fd); // Keep the original publisher's strict file-durability requirement.
    } finally { fs.closeSync(fd); }
    await stage.publish(path.basename(destination), { overwrite: false });
  } catch (failure) {
    // Another publisher can win. The caller must still verify the complete SHA-256 before success.
    if (failure?.code !== 'EEXIST' && failure?.code !== 'already-exists') throw failure;
    collision = true;
  } finally {
    // fs-safe deliberately preserves stages for indeterminate rename errors. Never force-delete them.
    // On a collision, success still depends on the caller verifying the complete canonical archive.
    const receipt = await stage.cleanup();
    if (receipt.resources !== 'closed' || receipt.status === 'failed' || (receipt.status === 'preserved' && !collision)) {
      throw Object.assign(new Error('Archive publication cleanup could not be verified'), { code: 'EIO' });
    }
  }
}
`;
