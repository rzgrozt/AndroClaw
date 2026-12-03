// Test-only comparison across relocated canonical databases; never changes persisted messages.
// OpenClaw 2026.10.2: session-accessor.sqlite-history-query-DsWWFGAJ.mjs hashes
// ["sqlite", database.path, agentId, sessionId, generation] for this opaque source.
// Archive sources likewise include their path and filesystem identity.
export function preservedHistory(messages) {
  const copy = structuredClone(messages);
  for (const message of copy) {
    const position = message?.__openclaw?.transcriptPosition;
    if (position && typeof position.source === 'string') {
      if (!/^[A-Za-z0-9_-]{43}$/.test(position.source)) throw new Error('Invalid canonical transcript source');
      position.source = '<relocated-storage-source>';
    }
  }
  return copy;
}
