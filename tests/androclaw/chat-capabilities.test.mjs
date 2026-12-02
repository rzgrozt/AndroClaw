import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { capabilityAgent, insertCapability, loadChatCapabilities, normalizeChatCapabilities, slashQuery } from '../../android/www/src/features/assistant/chatCapabilities.ts';

const command = (name, source = 'native', extra = {}) => ({ name, source, scope: 'both', textAliases: [`/${name}`], description: `${name} description`, ...extra });
test('slash discovery follows canonical aliases, scope and source without inventing skill commands', () => {
  const entries = normalizeChatCapabilities({ commands: [command('help'), command('research_2', 'skill', { skillDisplayName: 'Research' }), command('calendar', 'plugin'), command('hidden', 'native', { scope: 'native' }), command('unsafe', 'skill', { textAliases: ['/run\n'] })] }, {}, { skills: [{ name: 'Research' }, { name: 'Model only', userInvocable: false }, { name: 'Needs setup', eligible: false, missing: { bins: ['helper'], env: ['EXAMPLE_TOKEN'] } }] }, {}, false);
  assert.deepEqual(entries.filter(entry => entry.insertion).map(entry => [entry.label, entry.kind]), [['/help', 'command'], ['/research_2', 'skill'], ['/calendar', 'plugin']]);
  assert.equal(entries.find(entry => entry.label === 'Model only').insertion, undefined);
  assert.equal(entries.find(entry => entry.label === 'Needs setup').detail, 'Needs: helper, EXAMPLE_TOKEN');
});

test('tools retain session policy and plugin provenance; choosing never invokes a tool', () => {
  const entries = normalizeChatCapabilities({}, { groups: [{ label: 'Plugin tools', tools: [{ id: 'calendar.lookup', label: 'Calendar', pluginId: 'calendar', description: 'Find an event' }, { id: 'exec', deniedBySession: true }, { id: 'bad"\nname' }, { id: 'exec\n' }, { id: 'a'.repeat(201) }] }] }, {}, { plugins: [{ id: 'calendar', name: 'Calendar plugin', state: 'needs-setup' }] }, true);
  assert.match(entries[0].detail, /calendar.*Available to this conversation/);
  assert.equal(entries[0].insertion, 'Use the "calendar.lookup" tool to');
  assert.equal(entries.find(entry => entry.label === 'exec').insertion, undefined);
  assert.match(entries.find(entry => entry.id === 'plugin:calendar').detail, /needs-setup/);
  assert.equal(entries.length, 3);
});

test('inserting a capability preserves existing text and arguments, with no automatic send', () => {
  assert.equal(insertCapability('/rese', '/research_2'), '/research_2 ');
  assert.equal(insertCapability('/rese compare sources', '/research_2'), '/research_2 compare sources');
  assert.equal(insertCapability('find tomorrow’s meeting', 'Use the "calendar.lookup" tool to'), 'Use the "calendar.lookup" tool to find tomorrow’s meeting');
  assert.throws(() => insertCapability('x'.repeat(100_000), '/help'), /Shorten/);
  assert.equal(slashQuery('/'), ''); assert.equal(slashQuery('/re'), 're');
  for (const draft of ['hello /', '/research topic', '//', ' /', '/re\n']) assert.equal(slashQuery(draft), null);
});

test('discovery is scoped to the selected agent and advertises no unsupported methods', async () => {
  const calls = [];
  const result = await loadChatCapabilities({ request: async (method, params) => { calls.push({ method, params }); return method === 'commands.list' ? { commands: [command('help')] } : {}; } }, method => ['commands.list', 'tools.effective', 'skills.status'].includes(method), 'agent:research:chat:fixture');
  assert.equal(capabilityAgent('agent:research:chat:fixture'), 'research');
  assert.equal(capabilityAgent('custom-session'), undefined);
  assert.deepEqual(calls[0], { method: 'commands.list', params: { agentId: 'research', sessionKey: 'agent:research:chat:fixture', scope: 'text', includeArgs: true } });
  assert.deepEqual(calls[1], { method: 'tools.effective', params: { agentId: 'research', sessionKey: 'agent:research:chat:fixture' } });
  assert.equal(calls.some(call => call.method === 'plugins.list'), false);
  assert.match(result.warnings.join(' '), /plugins.list/);
});

test('failed effective-tool discovery never falls back to a broader catalog', async () => {
  const calls = [];
  const result = await loadChatCapabilities({ request: async method => { calls.push(method); if (method === 'tools.effective') throw Error('private credential must not appear'); return { commands: [command('help')] }; } }, () => true, 'agent:main:fixture');
  assert.equal(calls.includes('tools.catalog'), false);
  assert.equal(result.entries.some(entry => entry.kind === 'tool'), false);
  assert.equal(result.warnings.join('').includes('private credential'), false);
  assert.equal(result.entries[0].label, '/help');
});

test('pre-session tool catalog is accurately labelled and new sessions use the main agent', async () => {
  const calls = [];
  const result = await loadChatCapabilities({ request: async (method, params) => { calls.push({ method, params }); return { groups: [{ tools: [{ id: 'read' }] }] }; } }, method => method === 'tools.catalog', '');
  assert.deepEqual(calls, [{ method: 'tools.catalog', params: { agentId: 'main', includePlugins: true } }]);
  assert.match(result.entries[0].detail, /Availability checked/);
});

test('cancelled discovery rejects before issuing reads or adopting a stale result', async () => {
  const before = new AbortController(); before.abort();
  await assert.rejects(loadChatCapabilities({ request: async () => assert.fail('Must not read') }, () => true, '', before.signal), { name: 'AbortError' });
  const during = new AbortController();
  await assert.rejects(loadChatCapabilities({ request: async () => { during.abort(); return {}; } }, () => true, '', during.signal), { name: 'AbortError' });
});

test('malformed discovery entries are inert and duplicate commands collapse', () => {
  const entries = normalizeChatCapabilities({ commands: [null, 42, {}, command('help'), command('help')] }, { groups: [null, { tools: [null, { id: null }] }] }, { skills: [null, { name: 'disabled', disabled: true }] }, { plugins: [null] }, false);
  assert.equal(entries.length, 2);
  assert.equal(entries.find(entry => entry.label === 'disabled').detail, 'Disabled in OpenClaw');
});

test('browser and native discovery share the pinned engine contract fixture', () => {
  const fixture = JSON.parse(readFileSync(new URL('../../android/app/src/test/resources/compose/capabilities-reference.json', import.meta.url)));
  assert.deepEqual(normalizeChatCapabilities(fixture.commands, fixture.tools, fixture.skills, fixture.plugins, fixture.effective), fixture.expected);
});
