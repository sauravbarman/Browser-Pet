const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { existsSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { createServer } = require('node:http');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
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
  const listeners = [];
  let nextId = 0;
  let buffer = '';
  chrome.stdio[4].setEncoding('utf8');
  chrome.stdio[4].on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.method) {
        for (const listener of listeners) listener(message);
        continue;
      }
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
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0', error => {
      if (!error) return;
      pending.delete(id);
      reject(error);
    });
  });
  call.onEvent = listener => listeners.push(listener);
  return call;
}

async function waitFor(check, description, timeout = 5000) {
  const deadline = Date.now() + timeout;
  do {
    const value = await check();
    if (value) return value;
    await delay(50);
  } while (Date.now() < deadline);
  assert.fail('Timed out waiting for ' + description);
}

async function localPage(t) {
  assert.ok(browser, 'Install Chrome or set LOVEBUG_TEST_BROWSER to its executable.');
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<!doctype html><title>Lovebug smoke test</title><h1>Ordinary webpage</h1>' +
      '<textarea aria-label="Draft"></textarea><input type="checkbox" aria-label="Example checkbox">' +
      '<div contenteditable="true" role="textbox" aria-label="Editor">Draft</div><video muted></video>');
  });
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

async function openChrome(profile) {
  const chrome = spawn(browser, [
    ...(process.env.LOVEBUG_HEADED === '1' ? ['--window-size=1280,900'] : ['--headless']), '--no-first-run', '--no-default-browser-check', '--disable-gpu',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding', '--enable-unsafe-extension-debugging',
    '--remote-debugging-pipe', '--user-data-dir=' + profile.path,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : [])
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => chrome.once('close', resolve));
  profile.stop = async () => {
    chrome.kill();
    await closed;
  };
  const call = connect(chrome);
  const { id } = await call('Extensions.loadUnpacked', { path: resolve(__dirname, '..') });

  async function openTab(url) {
    const { targetId } = await call('Target.createTarget', { url });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    return { targetId, sessionId };
  }
  async function evaluate(tab, expression, userGesture = false) {
    const response = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture }, tab.sessionId);
    assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description);
    return response.result.value;
  }
  async function petShadow(page) {
    const { root } = await call('DOM.getDocument', { depth: -1, pierce: true }, page.sessionId);
    const html = root.children?.find(node => node.localName === 'html');
    const pet = html?.children?.find(node => node.localName === 'little-lovebug');
    return pet?.shadowRoots?.[0];
  }
  async function nodeInPet(page, selector) {
    const shadow = await petShadow(page);
    if (!shadow) return 0;
    const { nodeId } = await call('DOM.querySelector', { nodeId: shadow.nodeId, selector }, page.sessionId);
    return nodeId;
  }
  async function pet(page, functionDeclaration, ...args) {
    const shadow = await waitFor(() => petShadow(page), 'kitten on the webpage');
    const { object } = await call('DOM.resolveNode', { backendNodeId: shadow.backendNodeId }, page.sessionId);
    const response = await call('Runtime.callFunctionOn', {
      objectId: object.objectId, functionDeclaration, returnByValue: true,
      arguments: args.map(value => ({ value }))
    }, page.sessionId);
    assert.ok(!response.exceptionDetails, response.exceptionDetails?.exception?.description);
    return response.result.value;
  }
  const popup = await openTab('chrome-extension://' + id + '/popup.html');
  await waitFor(() => evaluate(popup, '!!document.getElementById("btnToyNow") && !!chrome.storage'), 'popup initialization');
  return {
    call, popup, openTab, evaluate, petShadow, nodeInPet, pet,
    async close() {
      await call('Browser.close').catch(() => {});
      await closed;
    }
  };
}

async function disposableProfile(t) {
  const profile = { path: await mkdtemp(join(tmpdir(), 'lovebug-popup-')) };
  t.after(async () => {
    await profile.stop?.();
    await rm(profile.path, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  });
  return profile;
}

module.exports = { localPage, openChrome, disposableProfile, waitFor };
