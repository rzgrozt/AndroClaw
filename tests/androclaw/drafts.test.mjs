import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DraftRepository, DRAFT_STORAGE_KEY } from '../../android/www/src/state/drafts/draftRepository.ts';
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
test('session drafts survive UI recreation without persisting attachments or canonical conversations', () => {
  const disk = storage(), drafts = new DraftRepository(disk);
  const file = { id: 'attachment', content: 'PRIVATE_FILE_BYTES', fileName: 'private-name', sizeBytes: 42 };
  drafts.set('a', { text: 'First draft', attachments: [file] });
  drafts.set('', { text: 'New conversation', model: 'provider/model', deliveryId: 'pending-delivery', attachments: [] });
  assert.equal(drafts.otherAttachmentBytes(''), 42);
  assert.doesNotMatch(disk.getItem(DRAFT_STORAGE_KEY), /PRIVATE_FILE_BYTES|private-name/);
  const restored = new DraftRepository(disk);
  assert.equal(restored.get('a').text, 'First draft');
  assert.deepEqual(restored.get('a').attachments, []);
  assert.match(restored.notice('a'), /Select the original attachments/);
  assert.equal(restored.get('').model, 'provider/model');
  assert.equal(restored.get('').deliveryId, 'pending-delivery');
  restored.remove('a');
  assert.equal(new DraftRepository(disk).get('a').text, '');
});
test('unavailable or bounded storage preserves current input and reports that it is not durable', () => {
  const disk = storage(), drafts = new DraftRepository(disk);
  for (let i = 0; i < 6; i++) drafts.set(`s-${i}`, { text: 'x'.repeat(100000), attachments: [] });
  assert.equal(drafts.get('s-5').text.length, 100000);
  assert.ok(disk.getItem(DRAFT_STORAGE_KEY).length <= 512000);
  assert.match(drafts.notice('s-5'), /could not be saved/);
  const denied = new DraftRepository({ getItem() { throw Error('Denied'); }, setItem() { throw Error('Denied'); } });
  denied.set('a', { text: 'Keep this', attachments: [] });
  assert.equal(denied.get('a').text, 'Keep this');
  assert.match(denied.notice('a'), /could not be saved/);
});
