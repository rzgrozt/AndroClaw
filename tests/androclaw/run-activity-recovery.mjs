// Verify actual Activity destruction independently of renderer crash recovery.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { APP, adb, waitDebugApp } from './android-webview.mjs';
import { activityState, setDontKeepActivities } from './android-lifecycle.mjs';
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
const beforeFlag = adb('shell', 'settings', 'get', 'global', 'always_finish_activities');
const pid = adb('shell', 'pidof', APP);
let page = await waitDebugApp();
const record = { ok: false };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  await page.evaluate('window.__activityRecoveryMarker = true');
  await setDontKeepActivities(true);
  adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  await delay(500);
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  let destroyed = false;
  for (let i = 0; i < 30; i++) {
    if (['DESTROYED', 'absent'].includes(activityState())) { destroyed = true; break; }
    await delay(300);
  }
  assert.equal(destroyed, true, 'Android did not destroy the Activity');
  assert.equal(adb('shell', 'pidof', APP), pid);
  record.activityDestroyed = true;
  page.close();
  adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  page = await waitDebugApp();
  assert.equal(await page.evaluate('!!window.__activityRecoveryMarker'), false);
  assert.equal(adb('shell', 'pidof', APP), pid);
  assert.equal((await page.native('runtime')).value.state.phase, 'running');
  record.freshUiWithSameHost = true;
  record.ok = true;
  console.log(JSON.stringify(record));
} catch (error) { record.error = error.message; throw error; }
finally {
  page.close();
  await setDontKeepActivities(beforeFlag === '1');
  adb('shell', 'settings', beforeFlag === 'null' ? 'delete' : 'put', 'global', 'always_finish_activities', ...(beforeFlag === 'null' ? [] : [beforeFlag]));
  adb('shell', 'am', 'start', '-n', `${APP}/com.openclaw.android.MainActivity`);
  writeFileSync('artifacts/qa/activity-recovery-qa.json', JSON.stringify(record, null, 2));
}
