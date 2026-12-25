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
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-gpu',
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

test('Unpacked Chrome extension acknowledges repeat popup actions and reports blocked actions', { timeout: 30000 }, async t => {
  const url = await localPage(t);
  const profile = await disposableProfile(t);
  const { call, popup, openTab, evaluate, petShadow, nodeInPet: findInPet } = await openChrome(profile);
  async function click(buttonId) {
    await evaluate(popup, `document.querySelector('#status').textContent = '';
      document.getElementById(${JSON.stringify(buttonId)}).click()`);
    return waitFor(() => evaluate(popup, 'document.querySelector("#status").textContent'), buttonId + ' feedback');
  }
  function setState(state) {
    return evaluate(popup, 'chrome.storage.local.set(' + JSON.stringify(state) + ')');
  }

  await setState({ surpriseGifts: false });
  const page = await openTab(url);
  const nodeInPet = selector => findInPet(page, selector);
  await call('Target.activateTarget', { targetId: page.targetId });
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, page.sessionId);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, page.sessionId);
  const shadow = await waitFor(() => petShadow(page), 'kitten on the webpage');
  const { object } = await call('DOM.resolveNode', { backendNodeId: shadow.backendNodeId }, page.sessionId);
  const footprint = await call('Runtime.callFunctionOn', {
    objectId: object.objectId,
    functionDeclaration: `function () {
      const anchor = this.querySelector('.anchor').getBoundingClientRect();
      const kitten = this.querySelector('.kitten').getBoundingClientRect();
      return { width: kitten.width, centered: (kitten.left + kitten.right - anchor.left - anchor.right) / 2, baseline: kitten.bottom - anchor.bottom };
    }`,
    returnByValue: true
  }, page.sessionId);
  assert.deepEqual(Object.fromEntries(Object.entries(footprint.result.value)
    .map(([key, value]) => [key, Math.round(value)])), { width: 163, centered: 0, baseline: 0 });
  assert.equal(await evaluate(popup, 'document.querySelector("img").getBoundingClientRect().width'), 105);
  await call('Runtime.callFunctionOn', {
    objectId: object.objectId,
    functionDeclaration: `function () {
      window.yarnStarts = 0;
      new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node.matches?.('.toy-yarn-fixed')) window.yarnStarts++;
          }
        }
      }).observe(this, { childList: true });
    }`
  }, page.sessionId);
  const yarnStarts = () => evaluate(page, 'window.yarnStarts');

  const beforeFirstClick = await yarnStarts();
  assert.match(await click('btnToyNow'), /Playtime started/);
  const afterFirstClick = await yarnStarts();
  assert.ok(afterFirstClick > beforeFirstClick, 'First click created a yarn ball');
  assert.match(await click('btnToyNow'), /Playtime started/);
  assert.ok(await yarnStarts() > afterFirstClick, 'Second click started a new chase');

  assert.match(await click('btnGiftNow'), /Turn on Surprise gifts/);
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
  await waitFor(async () => !(await nodeInPet('.toy-yarn-fixed')), 'motion setting to stop the toy');
  assert.match(await click('btnToyNow'), /reduced motion/);
  await setState({ surpriseGifts: true, hidden: true, sleeping: true });
  await waitFor(() => nodeInPet('.anchor.sleeping'), 'kitten to fall asleep');
  assert.match(await click('btnGiftNow'), /Gift delivered/);
  await waitFor(() => nodeInPet('.anchor.gift-active'), 'gift to appear');
  await waitFor(() => evaluate(popup, 'chrome.storage.local.get(["hidden", "sleeping"]).then(state => state.hidden === false && state.sleeping === false)'), 'kitten to show and wake');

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

async function visit(chrome, url, width, height, motion = 'reduce') {
  const page = await chrome.openTab(url);
  await chrome.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] }, page.sessionId);
  return page;
}

function care(chrome, page, label) {
  return chrome.pet(page, function (label) {
    if (this.querySelector('.panel').hidden) this.querySelector('.kitten').click();
    const button = [...this.querySelectorAll('.actions button')].find(item => item.textContent === label);
    button.click();
  }.toString(), label);
}

function stored(chrome, keys) {
  return chrome.evaluate(chrome.popup, 'chrome.storage.local.get(' + JSON.stringify(keys) + ')');
}

function positionInTab(chrome, page, point) {
  return chrome.pet(page, function (point) {
    const { left, top } = this.querySelector('.anchor').style;
    return Math.abs(parseFloat(left) - point.x * (innerWidth - 192)) < 1 &&
      Math.abs(parseFloat(top) - point.y * (innerHeight - 192)) < 1;
  }.toString(), point);
}

test('Unpacked Chrome preserves dragged position, care and explicit sleep and hide across tabs and restart', { timeout: 60000 }, async t => {
  const url = await localPage(t);
  const profile = await disposableProfile(t);
  let chrome = await openChrome(profile);
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false})');
  const second = await visit(chrome, url, 760, 540);
  const first = await visit(chrome, url, 1000, 700);
  await chrome.call('Target.activateTarget', { targetId: first.targetId });
  const point = await chrome.pet(first, function () {
    const rect = this.querySelector('.kitten').getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
  }.toString());
  await chrome.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 }, first.sessionId);
  const destination = { x: point.x - 300, y: point.y - 200 };
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...destination, button: 'left', buttons: 1 }, first.sessionId);
  await chrome.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...destination, button: 'left', clickCount: 1 }, first.sessionId);
  const { position } = await waitFor(async () => {
    const value = await stored(chrome, ['position']);
    return value.position?.x < 0.8 && value.position?.y < 0.8 && value;
  }, 'dragged position in storage');
  await chrome.call('Target.activateTarget', { targetId: second.targetId });
  await waitFor(() => positionInTab(chrome, second, position), 'drag position normalized to the second viewport');
  await care(chrome, second, 'Pet');
  await waitFor(async () => (await stored(chrome, ['happiness'])).happiness === 85, 'Pet happiness in storage');
  await waitFor(() => chrome.nodeInPet(first, '.meter span[style*="85%"]'), 'Pet happiness in the first tab');
  await care(chrome, first, 'Feed');
  await waitFor(async () => (await stored(chrome, ['happiness'])).happiness === 93, 'Feed happiness in storage');
  await waitFor(() => chrome.nodeInPet(second, '.meter span[style*="93%"]'), 'Feed happiness in the second tab');
  await care(chrome, second, 'Sleep');
  await waitFor(() => chrome.nodeInPet(first, '.anchor.sleeping'), 'sleep in both tabs');
  await chrome.evaluate(chrome.popup, 'document.querySelector("#visible").click()');
  await waitFor(async () => (await stored(chrome, ['hidden'])).hidden, 'explicit hide in storage');
  await chrome.close();

  chrome = await openChrome(profile);
  const reopened = await visit(chrome, url, 1100, 800);
  await chrome.call('Target.activateTarget', { targetId: reopened.targetId });
  await waitFor(() => chrome.nodeInPet(reopened, '.anchor.sleeping .meter span[style*="93%"]'), 'persisted sleep and happiness after restart');
  assert.ok(await positionInTab(chrome, reopened, position), 'Normalized position survived restart and viewport change');
  assert.ok(await chrome.evaluate(reopened, 'getComputedStyle(document.querySelector("little-lovebug")).display === "none"'));
  await chrome.evaluate(chrome.popup, 'document.querySelector("#visible").click()');
  await waitFor(() => chrome.evaluate(reopened, 'getComputedStyle(document.querySelector("little-lovebug")).display === "block"'), 'explicit show after restart');
  await delay(24200);
  assert.deepEqual(await stored(chrome, ['sleeping', 'hidden', 'happiness']), { sleeping: true, hidden: false, happiness: 93 });
});

function hasDisplay(chrome, page, display) {
  return chrome.evaluate(page, 'document.querySelector("little-lovebug") && getComputedStyle(document.querySelector("little-lovebug")).display === ' + JSON.stringify(display));
}

test('Unpacked Chrome hides only the local kitten during editing and fullscreen video', { timeout: 30000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false, hidden:false, sleeping:true})');
  const other = await visit(chrome, url, 800, 600);
  await waitFor(() => hasDisplay(chrome, other, 'block'), 'kitten in the second tab');
  const page = await visit(chrome, url, 1000, 700, 'no-preference');
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'sleeping kitten in the editing tab');

  await chrome.evaluate(page, 'document.querySelector("textarea").focus()');
  await waitFor(() => hasDisplay(chrome, page, 'none'), 'kitten to hide while editing');
  assert.ok(await hasDisplay(chrome, other, 'block'), 'Quiet mode did not hide the other tab');
  await chrome.evaluate(chrome.popup, 'document.querySelector("#btnToyNow").click()');
  await waitFor(() => chrome.evaluate(chrome.popup, 'document.querySelector("#status").textContent.includes("Leave the text field")'), 'blocked popup feedback');
  assert.deepEqual(await stored(chrome, ['hidden', 'sleeping']), { hidden: false, sleeping: true });
  await chrome.evaluate(page, 'document.querySelector("[contenteditable]").focus()');
  assert.ok(await hasDisplay(chrome, page, 'none'), 'The kitten stayed hidden when moving between editors');
  await chrome.evaluate(page, 'document.querySelector("input[type=checkbox]").focus()');
  await waitFor(() => hasDisplay(chrome, page, 'block'), 'kitten to return after editing');
  assert.ok(await chrome.nodeInPet(page, '.anchor.sleeping'));

  await chrome.evaluate(page, `(async () => {
    const video = document.querySelector('video');
    const canvas = document.createElement('canvas');
    canvas.getContext('2d').fillRect(0, 0, 10, 10);
    video.srcObject = canvas.captureStream(10);
    await video.play();
    window.testVideoCanvas = canvas;
  })()`);
  await chrome.evaluate(page, 'document.querySelector("video").requestFullscreen()', true);
  assert.ok(await chrome.evaluate(page, 'document.fullscreenElement === document.querySelector("video")'));
  await waitFor(() => hasDisplay(chrome, page, 'none'), 'kitten to hide during fullscreen video');
  assert.deepEqual(await stored(chrome, ['hidden', 'sleeping']), { hidden: false, sleeping: true });
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({hidden:true})');
  await chrome.evaluate(page, 'document.exitFullscreen()');
  await waitFor(() => hasDisplay(chrome, other, 'none'), 'explicit hide to reach the second tab');
  assert.ok(await hasDisplay(chrome, page, 'none'), 'Leaving fullscreen respected explicit hide');
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({hidden:false})');
  await waitFor(() => hasDisplay(chrome, page, 'block'), 'kitten to return after explicit Show');
  assert.ok(await chrome.nodeInPet(page, '.anchor.sleeping'));
});

test('Unpacked Chrome animates curiosity, varied petting and a wake-up stretch with motion safeguards', { timeout: 30000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false})');
  const page = await visit(chrome, url, 1000, 700, 'no-preference');
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  const pose = () => chrome.pet(page, function () {
    return getComputedStyle(this.querySelector('.gesture')).animationName;
  }.toString());
  const quickPet = () => chrome.pet(page, function () {
    this.querySelector('.kitten').dispatchEvent(new MouseEvent('dblclick'));
    return this.querySelector('.reaction').textContent;
  }.toString());
  await chrome.pet(page, function () {
    this.querySelector('.kitten').dispatchEvent(new PointerEvent('pointerenter'));
  }.toString());
  assert.equal(await pose(), 'curious-tilt');
  const firstPet = await quickPet();
  const firstGesture = await pose();
  const secondPet = await quickPet();
  assert.ok(firstPet && secondPet);
  assert.notEqual(secondPet, firstPet, 'Consecutive quick pets use different feedback');
  assert.notEqual(await pose(), firstGesture, 'Consecutive quick pets use different gestures');

  await care(chrome, page, 'Sleep');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'manual sleep');
  await chrome.pet(page, function () { this.querySelector('.kitten').click(); }.toString());
  assert.equal(await pose(), 'wake-stretch');
  await chrome.evaluate(page, 'document.querySelector("textarea").focus()');
  await waitFor(() => hasDisplay(chrome, page, 'none'), 'quiet time before automatic nap expires');
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({sleeping:true,wakeAt:Date.now()+300})');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'automatic nap');
  await delay(450);
  assert.equal((await stored(chrome, ['sleeping'])).sleeping, true);
  await chrome.evaluate(page, 'document.querySelector("textarea").blur()');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.waking'), 'automatic wake after editing');
  assert.equal(await pose(), 'wake-stretch');

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
  await waitFor(async () => await pose() === 'none', 'reduced motion style');
  assert.ok(await quickPet(), 'Reduced motion still renders petting feedback');
  assert.equal(await pose(), 'none');
  await care(chrome, page, 'Sleep');
  await chrome.pet(page, function () { this.querySelector('.kitten').click(); }.toString());
  assert.equal(await pose(), 'none', 'Reduced motion suppresses the wake stretch');
});
