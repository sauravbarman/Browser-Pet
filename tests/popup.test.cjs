const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');

const browser = [
  process.env.LOVEBUG_TEST_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].find(file => file && existsSync(file));

function connect(chrome) {
  const pending = new Map();
  let nextId = 0;
  let buffer = '';
  chrome.stdio[4].setEncoding('utf8');
  chrome.stdio[4].on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });
  function disconnect(error) {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }
  chrome.once('error', disconnect);
  chrome.once('exit', () => disconnect(new Error('Chrome exited')));
  return (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0', error => {
      if (!error) return;
      pending.delete(id);
      reject(error);
    });
  });
}

async function waitFor(check, description) {
  const deadline = Date.now() + 5000;
  do {
    const value = await check();
    if (value) return value;
    await delay(50);
  } while (Date.now() < deadline);
  assert.fail('Timed out waiting for ' + description);
}

test('Unpacked Chrome extension acknowledges repeat popup actions and reports blocked actions', { timeout: 30000 }, async t => {
  assert.ok(browser, 'Install Chrome or set LOVEBUG_TEST_BROWSER to its executable.');
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><title>Lovebug smoke test</title><h1>Ordinary webpage</h1>');
  });
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const profile = await mkdtemp(join(tmpdir(), 'lovebug-popup-'));
  const chrome = spawn(browser, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-gpu',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--enable-unsafe-extension-debugging',
    '--remote-debugging-pipe', '--user-data-dir=' + profile,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : [])
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => chrome.once('close', resolve));
  t.after(async () => {
    chrome.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  });
  const call = connect(chrome);
  const { id } = await call('Extensions.loadUnpacked', { path: resolve(__dirname, '..') });

  async function openTab(url) {
    const { targetId } = await call('Target.createTarget', { url });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    return { targetId, sessionId };
  }
  async function evaluate(tab, expression) {
    const response = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, tab.sessionId);
    assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description);
    return response.result.value;
  }
  async function nodeInPet(selector) {
    const { root } = await call('DOM.getDocument', { depth: -1, pierce: true }, page.sessionId);
    const html = root.children?.find(node => node.localName === 'html');
    const pet = html?.children?.find(node => node.localName === 'little-lovebug');
    const shadow = pet?.shadowRoots?.[0];
    if (!shadow) return 0;
    const { nodeId } = await call('DOM.querySelector', { nodeId: shadow.nodeId, selector }, page.sessionId);
    if (!nodeId) return 0;
    const { node } = await call('DOM.describeNode', { nodeId }, page.sessionId);
    return node.backendNodeId;
  }
  async function click(buttonId) {
    await evaluate(popup, `document.querySelector('#status').textContent = '';
      document.getElementById(${JSON.stringify(buttonId)}).click()`);
    return waitFor(() => evaluate(popup, 'document.querySelector("#status").textContent'), buttonId + ' feedback');
  }
  function setState(state) {
    return evaluate(popup, 'chrome.storage.local.set(' + JSON.stringify(state) + ')');
  }

  const page = await openTab('http://127.0.0.1:' + server.address().port);
  const popup = await openTab('chrome-extension://' + id + '/popup.html');
  await waitFor(() => evaluate(popup, '!!document.getElementById("btnToyNow") && !!chrome.storage'), 'popup initialization');
  await setState({ surpriseGifts: false });
  await call('Target.activateTarget', { targetId: page.targetId });
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, page.sessionId);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, page.sessionId);
  await waitFor(() => nodeInPet('.kitten'), 'kitten on the webpage');

  assert.match(await click('btnToyNow'), /Playtime started/);
  const firstYarn = await nodeInPet('.toy-yarn-fixed');
  assert.ok(firstYarn, 'First click created a yarn ball');
  assert.match(await click('btnToyNow'), /Playtime started/);
  const secondYarn = await nodeInPet('.toy-yarn-fixed');
  assert.ok(secondYarn, 'Second click created a yarn ball');
  assert.notEqual(secondYarn, firstYarn, 'Second click started a new chase');

  assert.match(await click('btnGiftNow'), /Turn on Surprise gifts/);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
  await waitFor(async () => !(await nodeInPet('.toy-yarn-fixed')), 'motion setting to stop the toy');
  assert.match(await click('btnToyNow'), /reduced motion/);
  await setState({ surpriseGifts: true, hidden: true, sleeping: true });
  await waitFor(() => nodeInPet('.anchor.sleeping'), 'kitten to fall asleep');
  assert.match(await click('btnGiftNow'), /Gift delivered/);
  assert.ok(await nodeInPet('.anchor.gift-active'));
  assert.deepEqual(await evaluate(popup, 'chrome.storage.local.get(["hidden", "sleeping"])'), { hidden: false, sleeping: false });

  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, page.sessionId);
  await setState({ position: { x: 0.5, y: 0.8 } });
  await waitFor(() => nodeInPet('.anchor[style*="left: 624px"]'), 'kitten at the center');
  assert.match(await click('btnPeekNow'), /closer to the left or right edge/);
  await setState({ position: { x: 0, y: 0.8 } });
  await waitFor(() => nodeInPet('.anchor[style*="left: 0px"]'), 'kitten at the edge');
  assert.match(await click('btnPeekNow'), /Peekaboo started/);

  const restricted = await openTab('about:blank');
  await call('Target.activateTarget', { targetId: restricted.targetId });
  assert.match(await click('btnToyNow'), /Open or refresh an ordinary webpage/);
});
