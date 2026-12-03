import assert from 'node:assert/strict';
import test from 'node:test';
import { preservedHistory } from './history-preservation.mjs';

const history = [
  { role: 'user', content: 'Keep every byte', timestamp: 123, __openclaw: { id: 'entry', transcriptPosition: { source: 'a'.repeat(43), rawSeq: 1, activity: { scopeId: 'scope' } } } },
  { role: 'assistant', content: [{ type: 'text', text: 'Second message' }], timestamp: 456 },
];

test('relocation ignores only the opaque storage source without mutating history', () => {
  const moved = structuredClone(history);
  moved[0].__openclaw.transcriptPosition.source = 'b'.repeat(43);
  assert.deepEqual(preservedHistory(moved), preservedHistory(history));
  assert.equal(history[0].__openclaw.transcriptPosition.source, 'a'.repeat(43));
  assert.equal(moved[0].__openclaw.transcriptPosition.source, 'b'.repeat(43));
});

test('content, ordering, timestamps and remaining metadata differences still fail preservation', () => {
  for (const change of [
    value => { value[0].role = 'assistant'; },
    value => { value[0].content += '!'; },
    value => { value[1].content[0].text += '!'; },
    value => { value[0].timestamp++; },
    value => { value[0].__openclaw.id = 'other'; },
    value => { value[0].__openclaw.transcriptPosition.rawSeq++; },
    value => { value[0].__openclaw.transcriptPosition.activity.scopeId = 'other'; },
    value => { delete value[0].__openclaw.transcriptPosition.source; },
    value => { value.reverse(); },
    value => { value.pop(); },
  ]) {
    const changed = structuredClone(history); change(changed);
    assert.notDeepEqual(preservedHistory(changed), preservedHistory(history));
  }
  const malformed = structuredClone(history);
  malformed[0].__openclaw.transcriptPosition.source = 'unexpected';
  assert.throws(() => preservedHistory(malformed), /Invalid canonical/);
});
