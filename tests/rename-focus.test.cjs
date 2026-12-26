const test = require('node:test');
const assert = require('node:assert/strict');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

test('Rename accepts multiple real keystrokes and persists while webpage editing still hides the pet', { timeout: 45000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false,hidden:false,sleeping:false,name:"Lovebug"})');
  const page = await chrome.openTab(url);
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  await chrome.call('Emulation.setDeviceMetricsOverride', { width: 1200, height: 850, deviceScaleFactor: 1, mobile: false }, page.sessionId);
  await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, page.sessionId);
  const state = () => chrome.pet(page, function () {
    const input = this.querySelector('.rename input');
    return { hostHidden: this.host.hidden, panelHidden: this.querySelector('.panel').hidden, renameHidden: this.querySelector('.rename').hidden,
      focused: this.activeElement === input, value: input.value, name: this.querySelector('.title').textContent };
  }.toString());
  const click = async (selector, label = '') => {
    const point = await chrome.pet(page, function (selector, label) {
      const nodes = [...this.querySelectorAll(selector)];
      const el = label ? nodes.find(node => node.textContent === label) : nodes[0];
      const r = el.getBoundingClientRect();
      return {x: Math.round(r.x+r.width/2),y: Math.round(r.y+r.height/2)};
    }.toString(), selector, label);
    await chrome.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 }, page.sessionId);
    await chrome.call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 }, page.sessionId);
  };
  const key = async (key, options = {}) => {
    await chrome.call('Input.dispatchKeyEvent', {type:'keyDown',key,...options}, page.sessionId);
    await chrome.call('Input.dispatchKeyEvent', {type:'keyUp',key,code:options.code,modifiers:options.modifiers}, page.sessionId);
  };
  const renameAndType = async name => {
    if ((await state()).panelHidden) {
      await click('.kitten');
      await waitFor(async () => !(await state()).panelHidden, 'care menu');
    }
    await click('.actions button', 'Rename');
    const initial = await state();
    assert.equal(initial.hostHidden, false, 'the pet must stay visible when its own field gets focus');
    assert.equal(initial.panelHidden, false, 'rename must not dismiss care');
    assert.equal(initial.renameHidden, false);
    assert.equal(initial.focused, true, 'rename field must retain keyboard focus');
    const modifiers = process.platform === 'darwin' ? 4 : 2;
    await key('a', {code:'KeyA',modifiers,windowsVirtualKeyCode:65});
    for (const ch of name) {
      await key(ch, {text:ch,unmodifiedText:ch,code:ch===' ' ? 'Space' : 'Key'+ch.toUpperCase(),windowsVirtualKeyCode:ch===' ' ? 32:ch.toUpperCase().charCodeAt(0)});
      assert.equal((await state()).focused, true, 'still focused after typing '+JSON.stringify(ch));
    }
    assert.equal((await state()).value, name);
  };
  const stored = () => chrome.evaluate(chrome.popup, 'chrome.storage.local.get("name").then(s=>s.name)');
  await waitFor(() => chrome.nodeInPet(page, '.kitten'), 'kitten loaded');
  // Many web apps bind shortcuts on document; a closed shadow root retargets
  // our text field as the custom host, which looks like a non-editor to them.
  await chrome.evaluate(page, `window.petKeysSeen=0;
    document.addEventListener('keydown', event => {
      if (event.target.localName === 'little-lovebug') {
        window.petKeysSeen++;
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() !== 'w') event.preventDefault();
      }
    });`);
  await renameAndType('Willow Rose');
  assert.equal(await chrome.evaluate(page,'window.petKeysSeen'),0,'page shortcuts must not see rename keystrokes');
  await click('.rename button');
  await waitFor(async () => await stored()==='Willow Rose', 'click save persistence');
  assert.equal((await state()).name,'Willow Rose');
  await renameAndType('Mochi');
  await key('Enter', {code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
  await waitFor(async () => await stored()==='Mochi', 'enter save persistence');
  assert.equal((await state()).name,'Mochi');
  // Quiet mode still responds to real webpages, not the cat's own shadow UI.
  await chrome.evaluate(page, 'document.querySelector("textarea").focus()');
  await waitFor(async () => (await state()).hostHidden,'quiet mode on page textarea');
  await key('x', {code:'KeyX',text:'x',windowsVirtualKeyCode:88});
  assert.equal(await chrome.evaluate(page,'document.querySelector("textarea").value'),'x');
  await chrome.evaluate(page, 'document.querySelector("[contenteditable]").focus()');
  assert.equal((await state()).hostHidden,true);
  await chrome.evaluate(page, 'document.querySelector("input[type=checkbox]").focus()');
  await waitFor(async () => !(await state()).hostHidden,'quiet mode restores on blur');
  await chrome.call('Page.reload', {}, page.sessionId);
  await waitFor(async () => (await state()).name === 'Mochi','name persisted on reload');
  await chrome.close();
});


test('Extension popup provides independent renaming even on a site that consumes keyboard input', { timeout: 45000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  const page = await chrome.openTab(url);
  await chrome.evaluate(chrome.popup, 'chrome.storage.local.set({surpriseGifts:false,hidden:false,name:"Lovebug"})');
  await waitFor(() => chrome.nodeInPet(page, '.kitten'), 'kitten loaded');
  await chrome.evaluate(page, 'document.addEventListener("keydown", e=>e.preventDefault(), true)');
  const popup = chrome.popup;
  await chrome.call('Target.activateTarget', { targetId: popup.targetId });
  await chrome.evaluate(popup, 'document.getElementById("renameToggle").click()');
  assert.equal(await chrome.evaluate(popup, 'document.activeElement.id'), 'renameName');
  assert.equal(await chrome.evaluate(popup, 'document.getElementById("renameForm").hidden'), false);
  const type = async str => {
    for (const ch of str) {
      const options = {key:ch,text:ch,unmodifiedText:ch,code:ch===' ' ? 'Space' : 'Key'+ch.toUpperCase(),windowsVirtualKeyCode:ch===' '?32:ch.toUpperCase().charCodeAt(0)};
      await chrome.call('Input.dispatchKeyEvent',{type:'keyDown',...options},popup.sessionId);
      await chrome.call('Input.dispatchKeyEvent',{type:'keyUp',key:ch,code:options.code},popup.sessionId);
    }
  };
  await type('Pink Willow');
  assert.equal(await chrome.evaluate(popup,'document.getElementById("renameName").value'),'Pink Willow');
  await chrome.call('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'}, popup.sessionId);
  await chrome.call('Input.dispatchKeyEvent', {type:'keyUp',key:'Enter',code:'Enter'}, popup.sessionId);
  await waitFor(() => chrome.evaluate(popup,'chrome.storage.local.get("name").then(s=>s.name==="Pink Willow")'),'popup saved name');
  await waitFor(() => chrome.pet(page,function(){return this.querySelector('.title').textContent==='Pink Willow';}.toString()),'existing webpage updated');
  assert.equal(await chrome.evaluate(popup,'document.getElementById("renameForm").hidden'),true);
  await chrome.evaluate(popup,'document.getElementById("renameToggle").click()');
  await type('Unsaved');
  await chrome.evaluate(popup,'document.getElementById("renameCancel").click()');
  assert.equal(await chrome.evaluate(popup,'chrome.storage.local.get("name").then(s=>s.name)'),'Pink Willow');
  assert.equal(await chrome.evaluate(popup,'document.getElementById("renameForm").hidden'),true);
  await chrome.close();
});
