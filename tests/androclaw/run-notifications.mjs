// Actual native delivery, Android notification taps and local Gateway runs. Emulator fixture only.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { APP, adb, waitDebugApp } from './android-webview.mjs';
import { connectDebugGateway } from './debug-gateway.mjs';
import { activityState, setDontKeepActivities } from './android-lifecycle.mjs';

assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
let app = await waitDebugApp();
const gateway = await connectDebugGateway();
const created = new Set();
const jobs = new Set();
const record = { at: new Date().toISOString(), device: 'API 36 x86_64 emulator, non-root app', provider: 'isolated loopback mock only', checks: [], ok: false };
const directory = new URL('../../artifacts/qa/', import.meta.url);
const checked = message => { record.checks.push(message); console.log('PASS ' + message); };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (name, predicate, timeout = 60000) => {
  const until = Date.now() + timeout;
  while (Date.now() < until) { if (await predicate()) return; await delay(350); }
  throw new Error(`Timed out: ${name}`);
};
const digest = value => createHash('sha256').update(value).digest('hex');
function notices() {
  // Never print or save the system-wide dump. Return only this debug package's active records.
  const dump = adb('shell', 'dumpsys', 'notification', '--noredact');
  const active = dump.split('  Notification attention state:')[0];
  return active.split('NotificationRecord(').slice(1).filter(block => block.split('\n')[0].includes(`pkg=${APP} `));
}
const hasNotice = (kind, tag) => notices().some(block => new RegExp(`channel=androclaw_notice_${kind}(?:_quiet)? `).test(block) && (!tag || block.includes(`tag=${tag} `)));
const key = () => app.evaluate('localStorage.getItem("androclaw.selectedSession")');
const wake = () => { adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'); adb('shell', 'wm', 'dismiss-keyguard'); };
const away = () => { adb('shell', 'input', 'keyevent', 'KEYCODE_HOME'); adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP'); };
const status = async () => (await app.native('notificationSettings')).value;
async function startTurn(text) {
  const createdSession = await gateway.request('sessions.create', { displayName: 'Native notification fixture', agentId: 'main', permissionMode: 'guarded', idempotencyKey: crypto.randomUUID() });
  created.add(createdSession.key);
  await gateway.request('chat.send', { sessionKey: createdSession.key, message: text, idempotencyKey: crypto.randomUUID() });
  let approval;
  await wait('actual command approval', async () => { approval = (await gateway.request('exec.approval.list')).find(item => item.request?.sessionKey === createdSession.key); return !!approval; });
  return { session: createdSession.key, approval };
}
async function tapNotice(title) {
  wake(); await delay(600);
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  let target;
  await wait('notification child in Android shade', () => {
    const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
    target = JSON.parse(execFileSync('python3', ['-c', `
import sys,json,xml.etree.ElementTree as E,re
text=sys.stdin.read(); start=text.find('<?xml'); end=text.find('</hierarchy>')
root=E.fromstring(text[start:end+12]); parents={child:parent for parent in root.iter() for child in parent}
nodes=[node for node in root.iter('node') if node.get('text')==sys.argv[1]]
result=None
for label in nodes:
 row=label
 while row in parents and not row.get('resource-id','').endswith('/expandableNotificationRow'): row=parents[row]
 candidate=row; action='tap'
 if row.get('clickable')!='true':
  group=row
  while group in parents and not group.get('resource-id','').endswith('/notification_children_container'): group=parents[group]
  container=parents.get(group)
  expand=next((node for node in container.iter('node') if node.get('resource-id','').endswith('/expand_button') and node.get('content-desc')=='Expand'),None) if container is not None else None
  if expand is None: continue
  candidate=expand;action='expand'
 bounds=[int(number) for number in re.findall(r'\\d+',candidate.get('bounds',''))]
 if len(bounds)==4: result={'action':action,'x':(bounds[0]+bounds[2])//2,'y':(bounds[1]+bounds[3])//2};break
# Android can hide every child title in a collapsed automatic group. Expand
# the app group using its visible header, then locate the actual child next poll.
if result is None:
 for row in root.iter('node'):
  if not row.get('resource-id','').endswith('/expandableNotificationRow'): continue
  descendants=list(row.iter('node'))
  if not any(n.get('resource-id','').endswith('/notification_children_container') for n in descendants): continue
  if not any(n.get('text')=='AndroClaw' for n in descendants): continue
  expand=next((n for n in descendants if n.get('resource-id','').endswith('/expand_button') and n.get('content-desc')=='Expand' and n.get('clickable')=='true'),None)
  if expand is None: continue
  bounds=[int(number) for number in re.findall(r'\\d+',expand.get('bounds',''))]
  if len(bounds)==4:
   result={'action':'expand','x':(bounds[0]+bounds[2])//2,'y':(bounds[1]+bounds[3])//2};break
print(json.dumps(result))
`, title], { input: xml, encoding: 'utf8' }));
    if (!target) { adb('shell', 'cmd', 'statusbar', 'expand-notifications'); return false; }
    if (target.action === 'expand') { adb('shell', 'input', 'tap', String(target.x), String(target.y)); return false; }
    return true;
  });
  writeFileSync(new URL('notification-shade.png', directory), execFileSync('adb', ['exec-out', 'screencap', '-p']));
  adb('shell', 'input', 'tap', String(target.x), String(target.y));
  await delay(500);
  // A notification can recreate an Activity or a renderer. Reattach to the actual current screen.
  app.close(); app = await waitDebugApp();
}

let saved;
try {
  const config = (await gateway.request('config.get')).config;
  assert.equal(config.agents.defaults.model.primary, 'androclaw-custom/mock-exec');
  assert.deepEqual(config.agents.defaults.model.fallbacks, []);
  assert.equal(config.models.providers['androclaw-custom'].baseUrl, 'http://127.0.0.1:18080/v1');
  saved = (await status()).preferences;
  await app.evaluate(`window.__notificationQa = []; window.addEventListener('native:assistant_result', event => { if (event.detail?.value?.route) window.__notificationQa.push({ route:event.detail.value.route, hash:location.hash }); }); window.addEventListener('hashchange', () => window.__notificationQa.push({ hash:location.hash }));`);
  assert.equal((await status()).systemAllowed, true, 'Enable this debug app in Android notification settings first');
  // The first turn tests approvals, not replies. Its denied completion must not
  // leave an identically titled reply alert ahead of the later target fixture.
  await app.native('notificationPreferences', { enabled: true, replies: false, approvals: true, tasks: true, quietEnabled: false });
  await wait('native event observer', async () => (await status()).observer.connected);
  away();
  const first = await startTurn('Native notification approval fixture; fixture-secret-must-not-appear.');
  const approvalTag = 'approvals:' + digest(first.approval.id);
  await wait('screen-off approval alert', () => hasNotice('approvals', approvalTag));
  const approvalBlock = notices().find(block => block.includes(`tag=${approvalTag} `));
  assert.ok(!approvalBlock.includes('fixture-secret-must-not-appear'));
  assert.ok(!approvalBlock.includes('echo androclaw-fixture'), 'Commands must not appear in Android notification text');
  checked('actual pending approval posts while backgrounded with the screen off; notification contains no command or prompt');
  await tapNotice('Approval needed');
  await wait('approval deep link', () => app.evaluate(`location.hash.includes(${JSON.stringify(first.approval.id)}) && !!document.querySelector('.focused-approval')`));
  assert.ok((await gateway.request('exec.approval.list')).some(item => item.id === first.approval.id), 'Opening an alert must not grant permission');
  writeFileSync(new URL('notification-approval-target.png', directory), execFileSync('adb', ['exec-out', 'screencap', '-p']));
  await app.evaluate(`[...document.querySelectorAll('.tab-surface:not([hidden]) button')].find(item => item.textContent === 'Deny').click()`, true);
  await wait('resolved alert removed', () => !hasNotice('approvals', approvalTag));
  checked('tapping approval alert opens and highlights the exact request, grants nothing, and Deny cancels its native alert');
  await wait('denied fixture finishes before enabling reply alerts', async () => !(await gateway.request('chat.history', { sessionKey: first.session, limit: 10 })).inFlightRun);
  await app.native('notificationPreferences', { replies: true });
  away();
  const second = await startTurn('Native notification reply fixture.');
  record.replySession = second.session;
  await gateway.request('exec.approval.resolve', { id: second.approval.id, decision: 'allow-once' });
  await wait('background final reply notification', () => hasNotice('replies', 'replies:' + digest(second.session)));
  await tapNotice('Assistant replies');
  await wait('conversation deep link', async () => await key() === second.session && await app.evaluate(`(()=>{const route=location.hash.slice(1).split('?');return route[0]==='/assistant'&&new URLSearchParams(route[1]||'').get('session')===${JSON.stringify(second.session)}})()`));
  await wait('canonical reply rendered after navigation', () => app.evaluate('document.querySelector(".assistant-screen")?.innerText.includes("MOCK-FINAL")'));
  checked('actual completed tool turn posts one private reply alert and its Android tap opens the canonical conversation');
  await app.native('notificationPreferences', { quietEnabled: true, quietStart: 0, quietEnd: 0 });
  away();
  const quiet = await startTurn('Native quiet-hours fixture.');
  const quietTag = 'approvals:' + digest(quiet.approval.id);
  await wait('quiet approval alert', () => hasNotice('approvals', quietTag));
  const quietBlock = notices().find(block => block.includes(`tag=${quietTag} `));
  assert.ok(quietBlock.includes('channel=androclaw_notice_approvals_quiet '), 'Quiet hours use the dedicated low-importance channel');
  assert.ok(/mSound=\s*null/.test(quietBlock), 'Quiet channel must have no sound');
  assert.ok(/mVibration=\s*null/.test(quietBlock), 'Quiet channel must have no vibration');
  checked('all-day quiet hours produce an actual silent Android notification');
  await gateway.request('exec.approval.resolve', { id: quiet.approval.id, decision: 'deny' });
  wake(); adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  await app.native('notificationPreferences', { approvals: false });
  away();
  const muted = await startTurn('Native granular-preference fixture.');
  await delay(2500);
  assert.equal(hasNotice('approvals', 'approvals:' + digest(muted.approval.id)), false);
  assert.ok((await gateway.request('exec.approval.list')).some(item => item.id === muted.approval.id));
  await gateway.request('exec.approval.resolve', { id: muted.approval.id, decision: 'deny' });
  checked('disabling approval alerts suppresses Android delivery while the canonical approval remains pending');
  wake(); adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  await app.native('notificationPreferences', { approvals: true, quietEnabled: false });
  const job = await gateway.request('cron.add', { name: 'Native scheduled-result fixture', enabled: true, schedule: { kind: 'at', at: new Date(Date.now() + 3600000).toISOString() }, sessionTarget: 'isolated', wakeMode: 'now', payload: { kind: 'agentTurn', message: 'Native scheduled-result fixture. Run the deterministic echo tool.' }, delivery: { mode: 'none' } });
  jobs.add(job.id); away();
  await gateway.request('cron.run', { id: job.id, mode: 'force' });
  let taskRun;
  await wait('actual stored scheduled result', async () => {
    for (const item of await gateway.request('exec.approval.list')) {
      if (item.request?.sessionKey?.includes(job.id)) await gateway.request('exec.approval.resolve', { id: item.id, decision: 'allow-once' });
    }
    taskRun = (await gateway.request('cron.runs', { id: job.id, limit: 5 })).entries?.find(run => run.action === 'finished' || run.status);
    return !!taskRun;
  }, 120000);
  const taskTag = 'tasks:' + digest(taskRun.sessionKey || job.id);
  await wait('scheduled-result notification', () => hasNotice('tasks', taskTag));
  await tapNotice('Scheduled tasks');
  await wait('scheduled-result deep link', () => app.evaluate(`location.hash.includes(${JSON.stringify(job.id)}) && !!document.querySelector('[role="dialog"]')`));
  checked('real background cron execution stores a result and its Android alert opens the exact task result sheet');
  // Android's Don't keep activities setting destroys the UI, leaving the foreground service intact.
  const oldFinish = adb('shell', 'settings', 'get', 'global', 'always_finish_activities');
  try {
    await setDontKeepActivities(true);
    adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
    await delay(500); away(); await delay(1200);
    await wait('actual Android Activity destruction', () => ['DESTROYED', 'absent'].includes(activityState()));
    record.activityDestroyed = true; app.close();
    const cold = await startTurn('Native Activity-destroyed notification fixture.');
    await wait('alert with Activity destroyed', () => hasNotice('approvals', 'approvals:' + digest(cold.approval.id)));
    await tapNotice('Approval needed');
    await wait('cold approval navigation', () => app.evaluate(`location.hash.includes(${JSON.stringify(cold.approval.id)}) && !!document.querySelector('.focused-approval')`));
    assert.ok((await gateway.request('exec.approval.list')).some(item => item.id === cold.approval.id));
    await gateway.request('exec.approval.resolve', { id: cold.approval.id, decision: 'deny' });
    checked('native observer delivers while Android destroys the Activity; tapping recreates the UI at the exact unapproved request');
  } finally {
    await setDontKeepActivities(oldFinish === '1');
    adb('shell', 'settings', oldFinish === 'null' ? 'delete' : 'put', 'global', 'always_finish_activities', ...(oldFinish === 'null' ? [] : [oldFinish]));
    adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
    app.close(); app = await waitDebugApp();
  }
  record.ok = true;
  console.log(JSON.stringify(record, null, 2));
} catch (error) { record.error = error.message; throw error; } finally {
  record.routingAudit = await app.evaluate('window.__notificationQa').catch(() => []);
  for (const sessionKey of created) await gateway.request('chat.abort', { sessionKey }).catch(() => {});
  for (const id of jobs) await gateway.request('cron.remove', { id }).catch(() => {});
  wake(); adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  if (saved) await app.native('notificationPreferences', saved).catch(() => {});
  writeFileSync(new URL('notifications-qa.json', directory), JSON.stringify(record, null, 2) + '\n');
  app.close(); await gateway.close();
}
