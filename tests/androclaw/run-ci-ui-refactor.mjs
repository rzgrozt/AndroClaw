// Broad UI acceptance against the existing APK/Gateway, with the isolated model only.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';
assert.equal(process.env.GITHUB_ACTIONS, 'true');
let page = await waitDebugApp();
const gateway = await connectDebugGateway();
const record = { at: new Date().toISOString(), provider: 'isolated deterministic fixture', checks: [], ok: false };
let created;
let skillRestore;
let scheduleCreated;
let agentCreated;
let agentSessionCreated;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function wait(description, predicate, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await predicate()) return; await delay(250); }
  throw new Error(`Timed out: ${description}`);
}
const click = selector => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`, true);
async function field(selector, value) {
  await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`, true);
}
async function reload() {
  await page.evaluate('setTimeout(()=>location.reload(),50)');
  page.close(); await delay(500); page = await waitDebugApp();
  await wait('reconnected UI', () => page.evaluate("document.querySelector('.conversation-title')?.innerText.includes('Connected')"));
}
try {
  const methods = new Set(gateway.hello.features.methods);
  record.capabilities = Object.fromEntries(Object.entries({
    workspace: ['agents.files.list', 'agents.files.get', 'agents.files.set', 'agents.workspace.list', 'agents.workspace.get'],
    agents: ['agents.list', 'agents.create', 'agents.update', 'agents.delete'],
    skills: ['skills.status', 'skills.update', 'skills.install'],
    integrations: ['channels.status', 'channels.logout'],
    browser: ['browser.request'],
    checkins: ['last-heartbeat', 'set-heartbeats'],
    plugins: [...methods].filter(method=>/^(mcp[.]|integrations[.]|plugins[.])/.test(method)),
    memory: [...methods].filter(method=>/memory|dream|consolid/i.test(method)),
  }).map(([feature, candidates]) => [feature, candidates.filter(method => methods.has(method))]));
  const config = (await gateway.request('config.get')).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.deepEqual(config.agents.defaults.model.fallbacks, []);
  await page.evaluate("localStorage.removeItem('androclaw.selectedSession');localStorage.removeItem('androclaw.drafts.v1');location.hash='#/assistant'");
  await reload();
  assert.equal(await page.evaluate("!document.querySelector('[aria-label=\"Conversation model\"]').disabled"), true);
  await click('[aria-label="Conversation model"]');
  await wait('model sheet', () => page.evaluate("!!document.querySelector('[aria-label=\"Search models\"]')"));
  await field('[aria-label="Search models"]', 'mock-exec');
  await wait('actual configured model', () => page.evaluate("[...document.querySelectorAll('.model-option')].some(b=>b.textContent.includes('mock-exec')&&b.textContent.includes('androclaw-custom'))"));
  await page.evaluate("[...document.querySelectorAll('.model-option')].find(b=>b.textContent.includes('mock-exec')&&b.textContent.includes('androclaw-custom')).click()", true);
  const draft = 'UI refactor draft preserved through recreation.';
  await field('[aria-label="Message your assistant"]', draft);
  await reload();
  assert.equal(await page.evaluate("document.querySelector('[aria-label=\"Message your assistant\"]').value"), draft);
  assert.match(await page.evaluate("document.querySelector('[aria-label=\"Conversation model\"]').textContent"), /mock-exec/);
  record.checks.push('New-conversation model selection and unsent text survive WebView recreation');
  await click('[aria-label="Send message"]');
  await wait('canonical session created', async () => !!(created = await page.evaluate("localStorage.getItem('androclaw.selectedSession')")));
  await wait('model applied before first delivery', async () => {
    const session = (await gateway.request('sessions.list', { limit: 100 })).sessions.find(session => session.key === created);
    return session?.model === 'mock-exec' && session?.modelProvider === 'androclaw-custom';
  });
  await wait('one canonical user message', async () => (await gateway.request('chat.history', { sessionKey: created, limit: 20 })).messages.filter(message => message.role === 'user').length === 1);
  await gateway.request('chat.abort', { sessionKey: created });
  record.checks.push('Chosen model is applied through canonical sessions.patch before the first chat.send');
  await click('[aria-label="Settings"]');
  await wait('global Settings', () => page.evaluate("location.hash==='#/settings'"));
  await page.evaluate("[...document.querySelectorAll('.setting-row')].find(b=>b.textContent.includes('Appearance')).click()", true);
  await wait('nested Settings route', () => page.evaluate("location.hash==='#/settings/appearance' && !!document.querySelector('.theme-options')"));
  adb('shell','input','keyevent','KEYCODE_BACK');
  await wait('Back returns to Settings', () => page.evaluate("location.hash==='#/settings'"));
  await click('[aria-label="Close settings"]');
  await wait('Settings returns to Assistant', () => page.evaluate("location.hash==='#/assistant'"));
  record.checks.push('Global Settings uses restorable nested hash routes and native Back returns to the parent');
  await page.evaluate("location.hash='#/mind'");
  await wait('memory workspace', () => page.evaluate("document.querySelector('[data-destination=mind]')?.innerText.includes('SOUL.md')"));
  await page.evaluate("[...document.querySelectorAll('[data-destination=mind] .memory-tile')].find(b=>b.textContent.includes('SOUL.md')).click()", true);
  await wait('readable memory file', () => page.evaluate("!!document.querySelector('.file-editor .markdown')"));
  await page.evaluate("[...document.querySelectorAll('.file-editor button')].find(b=>b.textContent==='Edit Markdown').click()", true);
  const original = (await gateway.request('agents.files.get', { agentId: 'main', name: 'SOUL.md' })).file.content;
  await field('textarea[aria-label="Edit SOUL.md"]', original + '\nUnsent UI fixture draft.');
  adb('shell','input','keyevent','KEYCODE_BACK');
  await wait('unsaved-change confirmation', () => page.evaluate("document.body.innerText.includes('Discard unsaved changes?')"));
  adb('shell','input','keyevent','KEYCODE_BACK');
  await wait('confirmation dismissed', () => page.evaluate("!document.body.innerText.includes('Discard unsaved changes?')"));
  assert.equal(await page.evaluate("document.querySelector('textarea[aria-label=\"Edit SOUL.md\"]').value.endsWith('Unsent UI fixture draft.')"), true);
  adb('shell','input','keyevent','KEYCODE_BACK');
  await wait('discard confirmation again', () => page.evaluate("document.body.innerText.includes('Discard unsaved changes?')"));
  await page.evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='Discard edits').click()", true);
  await wait('memory editor closed', () => page.evaluate("!document.querySelector('.file-editor')"));
  assert.equal((await gateway.request('agents.files.get', { agentId: 'main', name: 'SOUL.md' })).file.content, original);
  record.checks.push('Readable memory files retain Markdown editing and nested Back preserves unsaved input before explicit discard');
  await page.evaluate("location.hash='#/workspace'");
  await wait('canonical workspace files', () => page.evaluate("document.querySelector('[data-destination=workspace]')?.innerText.includes('SOUL.md')"));
  if (methods.has('agents.workspace.list') && methods.has('agents.workspace.get')) {
    assert.equal(await page.evaluate("document.querySelector('.workspace-files')?.dataset.workspaceBrowser"), 'scoped');
    assert.ok((await gateway.request('agents.workspace.list', { agentId: 'main', path: '', limit: 100 })).entries.some(entry=>entry.path==='SOUL.md'));
  }
  await page.evaluate("[...document.querySelectorAll('[data-destination=workspace] .setting-row')].find(b=>b.textContent.includes('SOUL.md')).click()", true);
  const expected = (await gateway.request('agents.files.get', { agentId: 'main', name: 'SOUL.md' })).file.content;
  await wait('workspace preview loaded', () => page.evaluate("!!document.querySelector('.workspace-preview .markdown') || !!document.querySelector('.workspace-file-content')"));
  if (await page.evaluate("!!document.querySelector('#workspace-file-mode')")) await page.evaluate("[...document.querySelectorAll('#workspace-file-mode button')].find(button=>button.textContent==='Source').click()", true);
  await wait('canonical file preview', () => page.evaluate(`document.querySelector('.workspace-file-content')?.textContent===${JSON.stringify(expected || 'This file is empty.')}`));
  adb('shell','input','keyevent','KEYCODE_BACK');
  await wait('file sheet closes', () => page.evaluate("!document.querySelector('.workspace-file-content')"));
  await page.evaluate("location.hash='#/workspace/skills'");
  await wait('installed skills', () => page.evaluate("location.hash==='#/workspace/skills' && !document.querySelector('[data-destination=workspace] .inline-status') && document.querySelectorAll('[data-destination=workspace] .skill-card').length>0"));
  record.checks.push('Workspace reads actual scoped files and installed skill eligibility from OpenClaw');
  if (methods.has('skills.update')) {
    const status = await gateway.request('skills.status', { agentId: 'main' });
    const skill = status.skills.find(skill => skill.skillKey && skill.eligible) || status.skills.find(skill => skill.skillKey);
    if (skill) {
      skillRestore = { skillKey: skill.skillKey, enabled: !skill.disabled };
      await field('[aria-label="Search workspace skills"]', skill.name);
      await wait('skill detail', () => page.evaluate(`!![...document.querySelectorAll('[data-destination=workspace] .skill-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(skill.name)})`));
      await page.evaluate(`[...document.querySelectorAll('[data-destination=workspace] .skill-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(skill.name)}).querySelector('summary').click()`, true);
      const selector = `button[aria-label=${JSON.stringify('Enable skill ' + skill.name)}]`;
      await wait('skill preference control', () => page.evaluate(`!!document.querySelector(${JSON.stringify(selector)}) && !document.querySelector(${JSON.stringify(selector)}).disabled`));
      await click(selector);
      await wait('canonical skill preference changes', async () => {
        const current = await gateway.request('skills.status', { agentId: 'main' }).catch(() => null);
        return current?.skills.find(item=>item.skillKey===skill.skillKey)?.disabled === !skill.disabled;
      });
      await wait('skill preference reread', () => page.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('aria-checked')===${JSON.stringify(String(!!skill.disabled))} && !document.querySelector(${JSON.stringify(selector)}).disabled`));
      await click(selector);
      await wait('canonical skill preference restored', async () => {
        const current = await gateway.request('skills.status', { agentId: 'main' }).catch(() => null);
        return current?.skills.find(item=>item.skillKey===skill.skillKey)?.disabled === !!skill.disabled;
      });
      skillRestore = null;
      record.checks.push('Advertised skill preferences update canonical configuration and restore the original state');
    }
  }
  writeFileSync('artifacts/qa/ui-workspace.png', execFileSync('adb', ['exec-out','screencap','-p']));
  if (['cron.add', 'cron.list', 'cron.update', 'cron.remove'].every(method=>methods.has(method))) {
    await page.evaluate("location.hash='#/activity'");
    await wait('schedule creation', () => page.evaluate("!!document.querySelector('[aria-label=\"Create schedule\"]') && !document.querySelector('[aria-label=\"Create schedule\"]').disabled"));
    await click('[aria-label="Create schedule"]');
    await wait('schedule form', () => page.evaluate("!!document.querySelector('.schedule-fields')"));
    const taskName = 'UI schedule acceptance ' + Date.now();
    await field('[role=dialog] input[maxlength="200"]', taskName);
    await field('[role=dialog] textarea', 'Read this isolated UI fixture when scheduled.');
    await page.evaluate("(()=>{const select=document.querySelector('.schedule-fields select');select.value='cron';select.dispatchEvent(new Event('change',{bubbles:true}))})()", true);
    await field('[aria-label="Cron expression"]', '0 9 1 1 *');
    await field('[aria-label="Timezone"]', 'UTC');
    await click('[role=dialog] button[type=submit]');
    await wait('canonical schedule created', async () => {
      const job = (await gateway.request('cron.list', { includeDisabled: true })).jobs.find(job=>job.name===taskName);
      if (!job) return false;
      scheduleCreated = job.id;
      return job.schedule.expr === '0 9 1 1 *' && job.schedule.tz === 'UTC' && job.payload.message === 'Read this isolated UI fixture when scheduled.';
    });
    await wait('schedule card refreshed', () => page.evaluate(`!![...document.querySelectorAll('.schedule-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(taskName)}) && !document.querySelector('.schedule-fields')`));
    await page.evaluate(`[...document.querySelectorAll('.schedule-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(taskName)}).querySelector('button[role=switch]').click()`, true);
    await wait('schedule paused canonically', async () => (await gateway.request('cron.list', { includeDisabled: true })).jobs.find(job=>job.id===scheduleCreated)?.enabled === false);
    await wait('schedule mutation finished', () => page.evaluate(`(()=>{const toggle=[...document.querySelectorAll('.schedule-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(taskName)})?.querySelector('button[role=switch]');return toggle&&!toggle.disabled&&toggle.getAttribute('aria-checked')==='false'})()`));
    await page.evaluate(`[...[...document.querySelectorAll('.schedule-card')].find(card=>card.querySelector('h3')?.textContent===${JSON.stringify(taskName)}).querySelectorAll('button')].find(button=>button.textContent.trim()==='Edit').click()`, true);
    await wait('edit schedule form', () => page.evaluate("!!document.querySelector('.schedule-fields')"));
    await field('[role=dialog] input[maxlength="200"]', taskName + ' edited');
    await click('[role=dialog] button[type=submit]');
    await wait('canonical schedule edited without resuming', async () => {
      const job = (await gateway.request('cron.list', { includeDisabled: true })).jobs.find(job=>job.id===scheduleCreated);
      return job?.name===taskName+' edited' && !job.enabled && job.schedule.expr==='0 9 1 1 *';
    });
    record.checks.push('Schedule UI creates explicit canonical recurrence, pauses it and edits without changing unrelated state');
    await wait('schedule editor closes after save', () => page.evaluate("!document.querySelector('.schedule-fields')"));
    await page.evaluate(`location.hash='#/activity?job='+encodeURIComponent(${JSON.stringify(scheduleCreated)})`);
    await wait('canonical job detail deep link', () => page.evaluate("!!document.querySelector('[role=dialog]') && document.querySelector('[role=dialog]').textContent.includes('No results yet')"));
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await wait('job detail Back clears its route', () => page.evaluate("location.hash==='#/activity' && !document.querySelector('[role=dialog]')"));
    record.checks.push('Task deep links open canonical results and native Back clears the modal target');
    await gateway.request('cron.remove', { id: scheduleCreated });
    scheduleCreated = null;
  }
  await page.evaluate("location.hash='#/mind'");
  await wait('Mind assistant navigation', () => page.evaluate("!!document.querySelector('#mind-tabs')"));
  if (['doctor.memory.status', 'doctor.memory.dreamDiary'].every(method=>methods.has(method))) {
    const status = await gateway.request('doctor.memory.status', { agentId: 'main', probe: false });
    const diary = await gateway.request('doctor.memory.dreamDiary', { agentId: 'main' });
    await click('.memory-consolidation > summary');
    const label = status.dreaming ? status.dreaming.enabled ? 'Enabled in configuration' : 'Disabled in configuration' : 'No consolidation configuration reported';
    await wait('actual memory consolidation status', () => page.evaluate(`document.querySelector('.memory-consolidation')?.textContent.includes(${JSON.stringify(label)})`));
    await click('.memory-consolidation details > summary');
    await wait('actual consolidation diary', () => page.evaluate(`!document.querySelector('.memory-consolidation')?.textContent.includes('Reading diary') && ${diary.found ? "!!document.querySelector('.memory-consolidation .markdown') || document.querySelector('.memory-consolidation')?.textContent.includes('recorded diary is empty')" : "document.querySelector('.memory-consolidation')?.textContent.includes('No consolidation diary reported')"}`));
    record.memoryConsolidation = { reported: !!status.dreaming, enabled: status.dreaming?.enabled, diaryFound: diary.found };
    record.checks.push('Mind reads agent-scoped consolidation configuration and canonical diary without mutating memory');
  }
  if (methods.has('last-heartbeat')) {
    const event = await gateway.request('last-heartbeat', {});
    await wait('actual check-in status', () => page.evaluate("!!document.querySelector('.heartbeat-status') && !document.querySelector('.heartbeat-status').textContent.includes('Reading status')"));
    record.heartbeat = { recorded: !!event, status: event?.status };
    assert.equal(await page.evaluate("document.querySelector('.heartbeat-status')?.textContent.includes('No check-in recorded')"), !event);
    record.checks.push('Mind reads the actual latest engine check-in without inventing consolidation state');
  }
  await page.evaluate("[...document.querySelectorAll('#mind-tabs button')].find(button=>button.textContent==='Assistants').click()", true);
  const canonicalAgents = (await gateway.request('agents.list')).agents;
  await wait('canonical assistant cards', () => page.evaluate(`document.querySelectorAll('.agent-card').length===${canonicalAgents.length}`));
  record.checks.push('Mind assistant cards render the canonical agent roster');
  if (['agents.create', 'agents.update', 'agents.delete', 'sessions.create'].every(method=>methods.has(method))) {
    const name = 'UI assistant ' + Date.now();
    await page.evaluate("[...document.querySelectorAll('.agent-manager button')].find(button=>button.textContent.trim()==='New assistant').click()", true);
    await wait('assistant create form', () => page.evaluate("!!document.querySelector('[role=dialog] input[maxlength=\"120\"]')"));
    await field('[role=dialog] input[maxlength="120"]', name);
    await click('[role=dialog] button[type=submit]');
    await wait('canonical assistant created', async () => {
      const agent = (await gateway.request('agents.list')).agents.find(agent=>agent.name===name || agent.identity?.name===name);
      if (!agent) return false;
      agentCreated = agent.id;
      return true;
    });
    await wait('created assistant card', () => page.evaluate(`!![...document.querySelectorAll('.agent-card')].find(card=>card.querySelector('.agent-name')?.textContent.trim()===${JSON.stringify(name)}) && !document.querySelector('[role=dialog]')`));
    await page.evaluate(`[...[...document.querySelectorAll('.agent-card')].find(card=>card.querySelector('.agent-name')?.textContent.trim()===${JSON.stringify(name)}).querySelectorAll('button')].find(button=>button.textContent.trim()==='Configure').click()`, true);
    await wait('assistant configuration form', () => page.evaluate("!!document.querySelector('[role=dialog] input[maxlength=\"120\"]')"));
    await field('[role=dialog] input[maxlength="120"]', name + ' edited');
    await click('[role=dialog] button[type=submit]');
    await wait('canonical assistant configuration edited', async () => (await gateway.request('agents.list')).agents.some(agent=>agent.id===agentCreated && (agent.name===name+' edited' || agent.identity?.name===name+' edited')));
    await wait('edited assistant card', () => page.evaluate(`!![...document.querySelectorAll('.agent-card')].find(card=>card.querySelector('.agent-name')?.textContent.trim()===${JSON.stringify(name+' edited')}) && !document.querySelector('[role=dialog]')`));
    await page.evaluate(`[...[...document.querySelectorAll('.agent-card')].find(card=>card.querySelector('.agent-name')?.textContent.trim()===${JSON.stringify(name+' edited')}).querySelectorAll('button')].find(button=>button.textContent.trim()==='Start conversation').click()`, true);
    await wait('specialized assistant conversation selected', () => page.evaluate(`localStorage.getItem('androclaw.selectedSession')?.startsWith(${JSON.stringify('agent:' + agentCreated + ':')}) && location.hash.startsWith('#/assistant?session=')`));
    const selected = await page.evaluate("localStorage.getItem('androclaw.selectedSession')");
    agentSessionCreated = selected;
    const sessions = (await gateway.request('sessions.list', { agentId: agentCreated, limit: 100 })).sessions;
    assert.equal(sessions.find(session=>session.key===selected)?.permissionMode, 'guarded');
    record.checks.push('Mind creates and configures a canonical assistant and starts an explicitly guarded conversation for it');
    await page.evaluate(`location.hash='#/assistant?session='+encodeURIComponent(${JSON.stringify(created)})`);
    await wait('main conversation restored before cleanup', () => page.evaluate(`localStorage.getItem('androclaw.selectedSession')===${JSON.stringify(created)}`));
  }

  if (methods.has('channels.status')) {
    await page.evaluate("location.hash='#/workspace/integrations'");
    await wait('connection status loaded', () => page.evaluate("!!document.querySelector('.integrations-panel') && !document.querySelector('.integrations-panel .inline-status')"));
    const status = await gateway.request('channels.status', { probe: false, timeoutMs: 10000 });
    assert.equal(await page.evaluate("document.querySelectorAll('.integration-card').length"), status.channelOrder.length);
    record.checks.push('Workspace connection inventory matches actual installed channel plugins');
  }
  if (methods.has('browser.request')) {
    await page.evaluate("location.hash='#/workspace/browser'");
    await wait('browser status loaded', () => page.evaluate("!!document.querySelector('.browser-panel') && !document.querySelector('.browser-panel .inline-status')"));
    let status;
    try { status = await gateway.request('browser.request', { target: 'host', method: 'GET', path: '/', timeoutMs: 10000 }); }
    catch (error) {
      const diagnostic = String(error.message).toLowerCase();
      record.browser = { unavailable: true, code: error.code || 'request-failed', diagnostics: ['disabled', 'not installed', 'not found', 'unsupported', 'executable', 'timeout'].filter(category=>diagnostic.includes(category)) };
    }
    if (status) {
      record.browser = { enabled: status.enabled, running: status.running, detected: !!(status.detectedBrowser || status.chosenBrowser), attachOnly: !!status.attachOnly };
      assert.equal(await page.evaluate(`document.querySelector('.browser-panel')?.textContent.includes(${JSON.stringify(status.running ? 'Running' : status.enabled ? 'Stopped' : 'Disabled in OpenClaw')})`), true);
      record.checks.push('Browser UI reflects the actual local engine status without launching or embedding page content');
    } else {
      assert.equal(await page.evaluate("!!document.querySelector('.browser-panel .error')"), true, 'The product must expose the actual unavailable state');
      record.checks.push('Existing local browser API is unavailable and the UI exposes the error');
    }
  }
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) {
  record.failure = error.message;
  try { record.surface = await page.evaluate(`({ switches:[...document.querySelectorAll('[data-destination=workspace] [role=switch]')].map(button=>({label:button.getAttribute('aria-label'),checked:button.getAttribute('aria-checked'),disabled:button.disabled,visible:!!button.getClientRects().length})), refreshing:document.querySelector('[data-destination=workspace]')?.textContent.includes('Refreshing skill'), updating:document.querySelector('[data-destination=workspace]')?.textContent.includes('Updating skill'), connected:document.querySelector('.conversation-title')?.textContent.includes('Connected') })`); } catch { /* Renderer may be replacing. */ }
  throw error;
}
finally {
  // These are isolated-fixture cleanup operations, not UI assertions. Retain
  // engine cleanup failures separately so they cannot prevent later UI checks.
  for (const [method, params] of [
    ...(agentSessionCreated ? [['sessions.delete', { key: agentSessionCreated, deleteTranscript: true }]] : []),
    ...(agentCreated ? [['agents.delete', { agentId: agentCreated, deleteFiles: true }]] : []),
  ]) {
    try { await gateway.request(method, params); }
    catch (error) { (record.cleanupWarnings ||= []).push({ method, code: error.code || 'request-failed', archiveExportPending: /transcript archive.*pending in SQLite/.test(String(error.message)) }); }
  }
  if (scheduleCreated) await gateway.request('cron.remove', { id: scheduleCreated }).catch(() => {});
  if (skillRestore) await gateway.request('skills.update', skillRestore).catch(() => {});
  if (created) await gateway.request('chat.abort', { sessionKey: created }).catch(() => {});
  writeFileSync('artifacts/qa/ui-refactor.json', JSON.stringify(record, null, 2) + '\n');
  page.close(); await gateway.close();
}
