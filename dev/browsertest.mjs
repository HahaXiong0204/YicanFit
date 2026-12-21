import './bundle.mjs';
import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import fs from 'node:fs';
const exe = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const root = fs.realpathSync('dev/checks');
const profile = fs.mkdtempSync(resolve(root, 'browser-run-'));
const chrome = spawn(
  exe,
  [
    '--headless=new',
    '--disable-gpu',
    '--disable-background-networking',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { windowsHide: true }
);
const chromeClosed = new Promise((r) => chrome.once('close', r));
const delay = (t) => new Promise((r) => setTimeout(r, t));
let ws;
try {
  const port = await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(Error('Timed out waiting for the headless test browser')), 25000);
    let buffer = '';
    function rejected(e) {
      clearTimeout(t);
      fail(e);
    }
    chrome.once('error', rejected);
    chrome.once('exit', (code) => rejected(Error(`Browser exited (${code})`)));
    chrome.stderr.on('data', (b) => {
      buffer = (buffer + String(b)).slice(-4000);
      const match = buffer.match(/ws:\/\/127\.0\.0\.1:(\d+)\//);
      if (match) {
        clearTimeout(t);
        ok(match[1]);
      }
    });
  });
  const p = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(
    (x) => x.type === 'page'
  );
  ws = new WebSocket(p.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let n = 0;
  const qs = new Map(),
    errs = [];
  ws.onmessage = (e) => {
    const x = JSON.parse(e.data);
    if (x.id) {
      qs.get(x.id)?.(x);
      qs.delete(x.id);
    }
    if (x.method === 'Runtime.exceptionThrown')
      errs.push(x.params.exceptionDetails.exception?.description?.slice(0, 180));
  };
  const call = (method, params = {}) =>
    new Promise((r, j) => {
      const id = ++n;
      qs.set(id, (x) => (x.error ? j(Error(x.error.message)) : r(x.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const x = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (x.exceptionDetails) throw Error(x.exceptionDetails.exception?.description?.slice(0, 340));
    return x.result.value;
  };
  const size = async (width, height, deviceScaleFactor = 1) =>
    call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  const shot = async (name) => {
    await delay(480);
    fs.writeFileSync(
      name,
      Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    );
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await size(390, 800);
  await run(
    'document.open();document.write(' +
      JSON.stringify(fs.readFileSync('dev/checks/frame.html', 'utf8')) +
      ');document.close()'
  );
  await delay(300);
  const check = async (expr, desc) => {
    if (!(await run(expr))) throw Error(desc);
    console.log('PASS', desc);
  };
  if (errs.length) throw Error(errs.join('\n'));
  const test = await import('./' + (process.argv[2] || 'screens') + '.mjs');
  await test.default({ size, call, run, delay, shot, check, errs });
  if (errs.length) throw Error(errs.join('\n'));
} finally {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
  ws?.close();
  const timer = setTimeout(() => chrome.kill(), 2400);
  await chromeClosed;
  clearTimeout(timer);
  // Delete only the temporary profile allocated for this test, never a shared Chrome directory.
  if (
    dirname(profile) === root &&
    profile.startsWith(resolve(root, 'browser-run-')) &&
    fs.realpathSync(profile) === profile
  ) {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 240 });
  }
}
