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
    '--remote-debugging-pipe',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] }
);
const chromeClosed = new Promise((r) => chrome.once('close', r));
const delay = (t) => new Promise((r) => setTimeout(r, t));
// Talk only to this child process. Some Windows hosts allocate TCP ports blocked by fetch.
const input = chrome.stdio[3],
  output = chrome.stdio[4];
const qs = new Map(),
  errs = [];
let n = 0,
  sessionId,
  stopped;
function abort(error) {
  stopped ??= error;
  for (const pending of qs.values()) pending.reject(stopped);
  qs.clear();
}
chrome.once('error', abort);
chrome.once('exit', (code) => abort(Error('Test browser exited with code ' + code)));
input.on('error', abort);
output.on('error', abort);
let buffer = '';
output.setEncoding('utf8');
output.on('data', (chunk) => {
  const packets = chunk.split('\0');
  packets[0] = buffer + packets[0];
  buffer = packets.pop();
  for (const packet of packets) {
    if (!packet) continue;
    let x;
    try {
      x = JSON.parse(packet);
    } catch (err) {
      abort(err);
      return;
    }
    if (x.id) {
      const pending = qs.get(x.id);
      qs.delete(x.id);
      if (x.error) pending?.reject(Error(x.error.message));
      else pending?.resolve(x.result);
    }
    if (x.method === 'Runtime.exceptionThrown' && x.sessionId === sessionId)
      errs.push(x.params.exceptionDetails.exception?.description?.slice(0, 180));
  }
});
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    if (stopped) return reject(stopped);
    const id = ++n;
    const timer = setTimeout(() => abort(Error('Timeout: ' + method)), 120000);
    qs.set(id, {
      resolve(x) {
        clearTimeout(timer);
        resolve(x);
      },
      reject(e) {
        clearTimeout(timer);
        reject(e);
      },
    });
    input.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
try {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await call('Target.attachToTarget', { targetId, flatten: true }));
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
  if (input.writable && !stopped) input.end(JSON.stringify({ id: ++n, method: 'Browser.close' }) + '\0');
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
