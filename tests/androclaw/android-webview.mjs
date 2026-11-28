// Debug APK integration helper. Never bundled into the app; talks only to trusted APK content.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
export const APP = 'com.androclaw.android.debug';
export const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' }).trim();

export async function connectDebugApp() {
  assert.match(adb('shell', 'id'), /uid=2000\(shell\)/, 'Run adb unroot before integration QA');
  const pid = adb('shell', 'pidof', APP);
  assert.match(pid, /^\d+$/, 'Launch the debug app first');
  const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
  let socket;
  let closed = false;
  const pending = new Map();
  let sequence = 0;
  try {
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const tab = tabs.find(item => item.url.split('#')[0] === 'https://appassets.androidplatform.net/www/index.html');
    assert.ok(tab, 'Only the trusted APK page may be exercised');
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error || message.result?.exceptionDetails) request.reject(new Error('Debug page evaluation failed'));
      else request.resolve(message.result);
    };
    socket.onclose = () => {
      for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('Debug renderer disconnected')); }
      pending.clear();
    };
    const evaluate = (expression, userGesture = false) => new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('Debug page response timed out')); }, 30000);
      pending.set(id, { resolve: result => resolve(result.result.value), reject, timer });
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture } }));
    });
    return {
      evaluate,
      // Debug-only CDP fault injection; never exposed through the production bridge.
      crashRenderer: () => socket.send(JSON.stringify({ id: ++sequence, method: 'Page.crash' })),
      native: (operation, args = {}) => evaluate(`new Promise(resolve => {
        const id = 'integration-' + crypto.randomUUID();
        const listener = event => { if (event.detail.id === id) {
          window.removeEventListener('native:assistant_result', listener); resolve(event.detail);
        }};
        window.addEventListener('native:assistant_result', listener);
        AndroClaw.request(id, ${JSON.stringify(operation)}, ${JSON.stringify(JSON.stringify(args))});
      })`),
      close: () => {
        if (closed) return;
        closed = true;
        for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('Debug session closed')); }
        pending.clear(); socket.close(); adb('forward', '--remove', `tcp:${port}`);
      },
    };
  } catch (error) { socket?.close(); adb('forward', '--remove', `tcp:${port}`); throw error; }
}

export async function waitDebugApp() {
  assert.match(adb('shell', 'id'), /uid=2000\(shell\)/, 'Run adb unroot before integration QA');
  const until = Date.now() + 20000;
  while (Date.now() < until) {
    try {
      const client = await connectDebugApp();
      if (await client.evaluate('document.readyState === "complete" && !!window.__oc && !!window.AndroClaw')) return client;
      client.close();
    } catch { /* The native WebView may still be attaching its signed page. */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Launch the debug APK and wait for its trusted WebView before QA');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const client = await waitDebugApp();
  try { console.log(JSON.stringify(await client.evaluate(process.argv[2] || 'document.body.innerText', process.argv.includes('--gesture')))); }
  finally { client.close(); }
}
