// Emulator-only lifecycle controls through Android's actual developer preference UI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { APP, adb } from './android-webview.mjs';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
export function activityState() {
  const blocks = adb('shell', 'dumpsys', 'activity', 'activities').split(/(?=^\s*\* Hist)/m);
  const block = blocks.find(part => part.includes(`packageName=${APP} `));
  return block ? /\bstate=(\w+)/.exec(block)?.[1] : 'absent';
}
export async function setDontKeepActivities(enabled) {
  assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  adb('shell', 'wm', 'dismiss-keyguard');
  assert.equal(adb('shell', 'settings', 'get', 'global', 'development_settings_enabled'), '1', 'Enable developer options on the QA emulator first; this helper never changes the master switch');
  adb('shell', 'am', 'start', '-a', 'android.settings.APPLICATION_DEVELOPMENT_SETTINGS', '--es', ':settings:fragment_args_key', 'immediately_destroy_activities');
  for (let i = 0; i < 20; i++) {
    const xml = adb('exec-out', 'uiautomator', 'dump', '/dev/tty');
    const preference = JSON.parse(execFileSync('python3', ['-c', String.raw`
import sys,json,xml.etree.ElementTree as E,re
text=sys.stdin.read(); start=text.find('<?xml'); end=text.find('</hierarchy>')
if start<0 or end<0: print('null'); sys.exit(0)
root=E.fromstring(text[start:end+12]); parents={c:p for p in root.iter() for c in p}
result=None
for label in root.iter('node'):
 if label.get('text','').replace('’',"'")!="Don't keep activities": continue
 row=label
 while row in parents:
  row=parents[row]
  toggle=next((n for n in row.iter('node') if n.get('checkable')=='true'),None)
  if toggle is not None:
   b=[int(n) for n in re.findall(r'-?\d+',label.get('bounds',''))]
   if len(b)==4: result={'checked':toggle.get('checked')=='true','x':(b[0]+b[2])//2,'y':(b[1]+b[3])//2}
   break
print(json.dumps(result))
`], { input: xml, encoding: 'utf8' }));
    if (!preference) { await delay(250); continue; }
    if (preference.checked !== enabled) {
      adb('shell', 'input', 'tap', String(preference.x), String(preference.y));
      await delay(400);
    }
    assert.equal(adb('shell', 'settings', 'get', 'global', 'always_finish_activities'), enabled ? '1' : '0');
    return;
  }
  throw Error('Android developer preference was not reachable');
}
