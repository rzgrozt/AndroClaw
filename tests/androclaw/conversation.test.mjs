import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adoptHistory, emptyConversation, messageText, messageTools, projectConversation } from '../../android/www/src/lib/conversation.ts';

const event = (sessionKey, runId, state, text) => ({ type: 'event', event: 'chat', payload: { sessionKey, runId, state, message: { content: text } } });
test('reconnect restores canonical messages, active response, run ownership and tools', () => {
  const restored = adoptHistory(emptyConversation('a'), { messages: [{ role: 'user', content: 'Hello' }], inFlightRun: {
    runId: 'run-a', text: 'Working', events: [{ stream: 'tool', data: { name: 'exec', phase: 'start' } }],
  } }, true);
  assert.equal(restored.runId, 'run-a'); assert.equal(restored.stream, 'Working'); assert.deepEqual(restored.tools, ['exec · start']); assert.equal(restored.messages.length, 1);
});
test('an older history reply cannot erase a newer streamed response', () => {
  const live = projectConversation(emptyConversation('a'), event('a', 'new', 'delta', 'Latest delta'));
  const merged = adoptHistory(live, { messages: [{ role: 'user', content: 'Hello' }], inFlightRun: { runId: 'old', text: 'Stale' } }, false);
  assert.equal(merged.stream, 'Latest delta'); assert.equal(merged.runId, 'new'); assert.equal(merged.messages.length, 1);
});
test('other sessions and late completion events cannot alter the current turn', () => {
  const live = projectConversation(emptyConversation('a'), event('a', 'new', 'delta', 'Live'));
  assert.equal(projectConversation(live, event('b', 'other', 'delta', 'Wrong')), live);
  assert.equal(projectConversation(live, event('a', 'old', 'final', 'Old turn')), live);
  assert.equal(projectConversation(live, { type: 'event', event: 'agent', payload: { sessionKey: 'a', runId: 'old', stream: 'tool', data: { name: 'exec', phase: 'end' } } }), live);
  assert.equal(projectConversation(live, event('a', 'new', 'aborted', '')).runId, '');
});
test('canonical idle history clears the restored Stop state and tool trace', () => {
  const live = projectConversation(emptyConversation('a'), event('a', 'run', 'delta', 'Old'));
  const idle = adoptHistory(live, { messages: [{ role: 'assistant', content: [{ type: 'text', text: 'Done' }] }] }, true);
  assert.equal(idle.runId, ''); assert.equal(idle.stream, ''); assert.equal(messageText(idle.messages[0]), 'Done');
  assert.deepEqual(messageTools({ content: [{ type: 'toolCall', name: 'exec' }, { type: 'text', text: 'Hello' }] }), ['exec']);
});
test('history refresh clears read failures while preserving a failed model turn', () => {
  const failed = projectConversation({ ...emptyConversation('a'), readError: 'Temporary disconnect' }, event('a', 'run', 'error', ''));
  const refreshed = adoptHistory(failed, { messages: [] }, true);
  assert.equal(refreshed.readError, ''); assert.match(refreshed.error, /model could not finish/);
  assert.equal(projectConversation(refreshed, event('a', 'next', 'delta', 'New reply')).error, '');
});

test('execution presentation retains real tool ownership and failure state across reconnect without invented progress', () => {
  let state = emptyConversation('a');
  const tool = (phase, isError) => ({ type: 'event', event: 'agent', payload: { sessionKey: 'a', runId: 'run', stream: 'tool', data: { name: 'exec', toolCallId: 'call-a', phase, isError } } });
  state = projectConversation(state, tool('start'));
  state = projectConversation(state, tool('end', true));
  assert.equal(state.toolEvents.length, 1);
  assert.deepEqual(state.toolEvents[0], { key: 'call-a', name: 'exec', phase: 'end', isError: true });
  const restored = adoptHistory(emptyConversation('a'), { inFlightRun: { runId: 'run', events: [tool('end', true).payload] } }, true);
  assert.deepEqual(restored.toolEvents, state.toolEvents);
  assert.deepEqual(adoptHistory(restored, { messages: [] }, true).toolEvents, []);
});
