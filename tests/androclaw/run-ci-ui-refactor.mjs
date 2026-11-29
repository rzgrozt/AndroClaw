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
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.failure = error.message; throw error; }
finally {
  if (skillRestore) await gateway.request('skills.update', skillRestore).catch(() => {});
  if (created) await gateway.request('chat.abort', { sessionKey: created }).catch(() => {});
  writeFileSync('artifacts/qa/ui-refactor.json', JSON.stringify(record, null, 2) + '\n');
  page.close(); await gateway.close();
}
