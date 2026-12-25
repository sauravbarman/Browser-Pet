const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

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
  await chrome.evaluate(chrome.popup, 'document.querySelector("#activity").value="calm"; document.querySelector("#activity").dispatchEvent(new Event("change"))');
  await waitFor(async () => (await stored(chrome, ['activity'])).activity === 'calm', 'Calm preset in storage');
  await chrome.evaluate(chrome.popup, 'document.querySelector("#visible").click()');
  await waitFor(async () => (await stored(chrome, ['hidden'])).hidden, 'explicit hide in storage');
  await chrome.close();

  chrome = await openChrome(profile);
  await waitFor(() => chrome.evaluate(chrome.popup, 'document.querySelector("#activity").value === "calm"'), 'Calm preset after restart');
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

test('Unpacked Chrome recovers from a remote yarn interruption and a nap deadline during drag', { timeout: 30000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false,position:{x:.5,y:.8}})');
  const page = await visit(chrome, url, 1200, 800, 'no-preference');
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  await waitFor(() => hasDisplay(chrome, page, 'block'), 'foreground kitten');
  await chrome.evaluate(chrome.popup, 'document.querySelector("#btnToyNow").click()');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.walking'), 'yarn chase walk');

  async function drag(tab, dx, dy, release = true) {
    const point = await chrome.pet(tab, function () {
      const rect = this.querySelector('.kitten').getBoundingClientRect();
      return { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
    }.toString());
    const destination = { x: point.x + dx, y: point.y + dy };
    await chrome.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 }, tab.sessionId);
    await chrome.call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...destination, button: 'left', buttons: 1 }, tab.sessionId);
    const up = () => chrome.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...destination, button: 'left', clickCount: 1 }, tab.sessionId);
    if (release) await up();
    return up;
  }

  // A real second-tab drag is covered by the restart test. This storage event stands in for
  // its write without switching focus, so the visibility handler cannot mask the bug.
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({position:{x:.2,y:.65,writer:"second-tab"}})');
  await waitFor(() => positionInTab(chrome, page, { x: .2, y: .65 }), 'incoming position');
  await waitFor(async () => !(await chrome.nodeInPet(page, '.toy-yarn-fixed')), 'interrupted yarn to be removed');

  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({sleeping:true,wakeAt:null})');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'nap ready for a held pointer');
  await chrome.pet(page, function () {
    const kitten = this.querySelector('.kitten');
    kitten.addEventListener('pointerdown', event => { kitten.dataset.testPointer = String(event.pointerId); }, { once: true });
  }.toString());
  const release = await drag(page, 0, 0, false);
  await waitFor(() => chrome.pet(page, function () {
    const kitten = this.querySelector('.kitten');
    return Boolean(kitten.dataset.testPointer && kitten.hasPointerCapture(Number(kitten.dataset.testPointer)));
  }.toString()), 'actual held pointer capture');
  // Start the deadline only once the pointer is captured; slow browser setup must not consume it.
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({wakeAt:Date.now()+1000})');
  await delay(1150);
  assert.equal((await stored(chrome, ['sleeping'])).sleeping, true, 'The kitten waits for the held pointer');
  assert.ok(await chrome.pet(page, function () {
    const kitten = this.querySelector('.kitten');
    return kitten.hasPointerCapture(Number(kitten.dataset.testPointer));
  }.toString()), 'The deadline update did not release the held pointer');
  // Suppress the click so it cannot wake the kitten and hide a failed deadline retry.
  await chrome.pet(page, function () {
    this.querySelector('.kitten').addEventListener('click', event => event.stopImmediatePropagation(), { capture: true, once: true });
  }.toString());
  await release();
  await waitFor(async () => !(await stored(chrome, ['sleeping'])).sleeping, 'automatic wake after releasing the pointer');
});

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
  const pose = (pseudo = null) => chrome.pet(page, function (pseudo) {
    return getComputedStyle(this.querySelector('.gesture'), pseudo).animationName;
  }.toString(), pseudo);
  const quickPet = () => chrome.pet(page, function () {
    this.querySelector('.kitten').dispatchEvent(new MouseEvent('dblclick'));
    return this.querySelector('.reaction').textContent;
  }.toString());
  await chrome.pet(page, function () {
    this.querySelector('.kitten').dispatchEvent(new PointerEvent('pointerenter'));
  }.toString());
  const spritePose = () => chrome.pet(page, function () {
    return getComputedStyle(this.querySelector('.sprite')).animationName;
  }.toString());
  assert.match(await spritePose(), /^hd-look-(left|right)$/);
  const firstPet = await quickPet();
  const firstGesture = await spritePose();
  const secondPet = await quickPet();
  assert.ok(firstPet && secondPet);
  assert.notEqual(secondPet, firstPet, 'Consecutive quick pets use different feedback');
  assert.match(firstGesture, /^hd-pet-/);
  assert.notEqual(await spritePose(), firstGesture, 'Consecutive quick pets use different drawn gestures');

  await care(chrome, page, 'Sleep');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'manual sleep');
  await chrome.pet(page, function () { this.querySelector('.kitten').click(); }.toString());
  assert.equal(await spritePose(), 'hd-stretch');
  await chrome.evaluate(page, 'document.querySelector("textarea").focus()');
  await waitFor(() => hasDisplay(chrome, page, 'none'), 'quiet time before automatic nap expires');
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({sleeping:true,wakeAt:Date.now()+300})');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.sleeping'), 'automatic nap');
  await delay(450);
  assert.equal((await stored(chrome, ['sleeping'])).sleeping, true);
  await chrome.evaluate(page, 'document.querySelector("textarea").blur()');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.waking'), 'automatic wake after editing');
  assert.equal(await spritePose(), 'hd-stretch');

  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
  await waitFor(async () => await pose() === 'none', 'reduced motion style');
  assert.ok(await quickPet(), 'Reduced motion still renders petting feedback');
  assert.equal(await pose(), 'none');
  await care(chrome, page, 'Sleep');
  await chrome.pet(page, function () { this.querySelector('.kitten').click(); }.toString());
  assert.equal(await pose(), 'none', 'Reduced motion suppresses the wake stretch');
});

test('Unpacked Chrome uses real preset timings, defaults legacy data and recovers dropped callbacks', { timeout: 90000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({happiness:91,surpriseGifts:false})');
  assert.deepEqual(await stored(chrome, ['activity', 'happiness']), { happiness: 91 });
  assert.equal(await chrome.evaluate(chrome.popup, 'document.querySelector("#activity").value'), 'normal');
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({activity:"old-unknown-value"})');
  await waitFor(() => chrome.evaluate(chrome.popup, 'document.querySelector("#activity").value === "normal"'), 'legacy activity fallback');
  const popupRoot = await chrome.call('DOM.getDocument', {}, chrome.popup.sessionId);
  const select = await chrome.call('DOM.querySelector', { nodeId: popupRoot.root.nodeId, selector: '#activity' }, chrome.popup.sessionId);
  const { nodes } = await chrome.call('Accessibility.getPartialAXTree', { nodeId: select.nodeId }, chrome.popup.sessionId);
  assert.equal(nodes.find(node => node.role?.value === 'combobox')?.name.value, 'Activity');

  const page = await chrome.openTab('about:blank');
  const cdp = (method, params) => chrome.call(method, params, page.sessionId);
  let extensionContext;
  chrome.call.onEvent(event => {
    if (event.sessionId !== page.sessionId || event.method !== 'Runtime.executionContextCreated') return;
    if (event.params.context.name === 'Little Lovebug') extensionContext = event.params.context.id;
  });
  await cdp('Runtime.enable');
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  await cdp('Page.navigate', { url });
  await waitFor(() => extensionContext, 'extension context for the real scheduler');
  await chrome.pet(page, function () {
    const anchor = this.querySelector('.anchor');
    window.idleStarts = [];
    window.idleTestReady = performance.now();
    let previous;
    new MutationObserver(() => {
      const action = [...anchor.classList].find(name => /^(grooming|yawning|tail-swish|curious-)/.test(name));
      if (action && action !== previous) window.idleStarts.push({ action, at: performance.now() });
      previous = action;
    }).observe(anchor, { attributes: true, attributeFilter: ['class'] });
  }.toString());

  const samples = () => chrome.evaluate(page, 'window.idleStarts');
  async function waitForPose(index, start, min, max, label) {
    const first = await waitFor(async () => (await samples())[index], label + ' idle pose', max + 3500);
    assert.ok(first.at - start >= min && first.at - start <= max,
      label + ' first pose delay was ' + Math.round(first.at - start) + ' ms');
  }
  async function changeActivity(value) {
    await waitFor(async () => !(await chrome.nodeInPet(page, '.anchor:is(.grooming,.yawning,.tail-swish,.curious-left,.curious-right)')), 'previous gesture to finish');
    const before = (await samples()).length;
    const start = await chrome.evaluate(page, 'performance.now()');
    await chrome.evaluate(chrome.popup, '(() => {const select=document.querySelector("#activity"); select.value=' +
      JSON.stringify(value) + '; select.dispatchEvent(new Event("change"));})()');
    await waitFor(async () => (await stored(chrome, ['activity'])).activity === value, 'saved ' + value);
    return { before, start };
  }

  async function dropCallback(method, name) {
    const injection = await cdp('Runtime.evaluate', {
      contextId: extensionContext,
      expression: '(' + function (method, name) {
        if (typeof harness !== 'undefined') throw new Error('Unexpected harness');
        const original = window[method];
        window[method] = function (callback, ...args) {
          if (callback?.name === name) {
            window.testDroppedCallback = name;
            window[method] = original;
            return 0;
          }
          return original.call(this, callback, ...args);
        };
        return true;
      }.toString() + ')(' + JSON.stringify(method) + ',' + JSON.stringify(name) + ')',
      returnByValue: true
    });
    assert.equal(injection.result.value, true);
  }
  async function droppedCallback() {
    const result = await cdp('Runtime.evaluate', { contextId: extensionContext, expression: 'window.testDroppedCallback', returnByValue: true });
    return result.result.value;
  }

  const ready = await chrome.evaluate(page, 'window.idleTestReady');
  await waitForPose(0, ready, 7000, 15500, 'Normal');
  await dropCallback('setTimeout', 'runIdle');
  const playful = await changeActivity('playful');
  await waitForPose(playful.before, playful.start, 4500, 11500, 'Playful with its first idle timer dropped');
  assert.equal(await droppedCallback(), 'runIdle');
  await dropCallback('setTimeout', 'clearPose');
  const calm = await changeActivity('calm');
  await waitForPose(calm.before, calm.start, 15500, 25500, 'Calm');
  await waitFor(async () => !(await chrome.nodeInPet(page, '.anchor:is(.grooming,.yawning,.tail-swish,.curious-left,.curious-right)')), 'watchdog to release the pose without its timer');
  assert.equal(await droppedCallback(), 'clearPose');
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const reduced = await changeActivity('playful');
  await delay(9300);
  assert.equal((await samples()).length, reduced.before, 'Reduced motion suppresses even the Playful idle gestures');

  await changeActivity('calm');
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({position:{x:0,y:.8}})');
  await waitFor(() => positionInTab(chrome, page, { x: 0, y: .8 }), 'kitten at the peekaboo edge');
  await dropCallback('requestAnimationFrame', 'frameOut');
  await chrome.evaluate(chrome.popup, 'document.querySelector("#btnPeekNow").click()');
  await waitFor(() => chrome.nodeInPet(page, '.anchor.walking'), 'stalled peekaboo walk');
  assert.equal(await droppedCallback(), 'frameOut');
  await waitFor(async () => !(await chrome.nodeInPet(page, '.anchor.walking')), 'watchdog to release peekaboo without its frame', 14000);
  await chrome.evaluate(chrome.popup, 'document.querySelector("#btnToyNow").click()');
  await waitFor(() => chrome.nodeInPet(page, '.toy-yarn-fixed'), 'manual toy after watchdog recovery in Calm');
});
