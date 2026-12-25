const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

async function setup(t, activity) {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  const home = { x: .87, y: .82 };
  const set = patch => chrome.evaluate(chrome.popup, 'chrome.storage.local.set(' + JSON.stringify(patch) + ')');
  const saved = () => chrome.evaluate(chrome.popup, 'chrome.storage.local.get(["position","activity","sleeping","hidden"])');
  await set({ activity, surpriseGifts: false, position: home });
  async function visit(width = 1200, height = 800) {
    const page = await chrome.openTab('about:blank');
    await chrome.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
    await chrome.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] }, page.sessionId);
    await chrome.call('Target.activateTarget', { targetId: page.targetId });
    await chrome.call('Page.navigate', { url }, page.sessionId);
    await waitFor(() => chrome.petShadow(page), 'unpacked kitten');
    return page;
  }
  const state = page => chrome.pet(page, function () {
    const a = this.querySelector('.anchor');
    return { x: parseFloat(a.style.left), y: parseFloat(a.style.top), walking: a.classList.contains('walking'),
      curious: a.classList.contains('curious-left') || a.classList.contains('curious-right'),
      visible: !this.host.hidden, sleeping: a.classList.contains('sleeping'),
      width: innerWidth, height: innerHeight, focused: document.hasFocus() };
  }.toString());
  const motion = (page, value) => chrome.call('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value}] },page.sessionId);
  const size = (page, width, height) => chrome.call('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:1,mobile:false},page.sessionId);
  return { chrome, home, set, saved, visit, state, motion, size };
}
function bounded(p) {
  return p.x >= -.01 && p.y >= -.01 && p.x <= Math.max(0,p.width-192)+.01 && p.y <= Math.max(0,p.height-192)+.01;
}
function at(p, target) {
  return Math.abs(p.x-target.x*Math.max(0,p.width-192)) < 1 && Math.abs(p.y-target.y*Math.max(0,p.height-192)) < 1;
}
test('Production Normal explores continuously, investigates at arrival, and keeps manual placement separate', {timeout:80000}, async t => {
  const {chrome, home, set, saved, visit, state} = await setup(t,'normal');
  const page=await visit();
  const initial=await state(page);
  assert.ok(initial.focused && at(initial,home));
  await waitFor(async()=> (await state(page)).walking,'autonomous walk',30000);
  const positions=[];
  for (let i=0;i<8;i++) { positions.push(await state(page)); await delay(120); }
  assert.ok(positions.every(bounded),'walk remains within viewport');
  assert.ok(positions.some((p,i)=>i>0 && Math.hypot(p.x-positions[i-1].x,p.y-positions[i-1].y)>1),'actual intermediate movement');
  const arrived=await waitFor(async()=> {const p=await state(page); return !p.walking && Math.abs(p.x-initial.x)>55 && p;},'distinct destination',14000);
  assert.ok(bounded(arrived));
  assert.deepEqual((await saved()).position,home,'autonomous walk never rewrites shared manual position');
  await waitFor(async()=> (await state(page)).curious,'investigates destination',8000);
  const second=await visit(900,700);
  assert.ok(at(await state(second),home),'other tab starts at manual placement');
  await delay(800);
  assert.ok(!((await state(page)).walking),'hidden tab cannot compete');
  const newHome={x:.38,y:.63};
  await set({position:newHome});
  await waitFor(async()=>at(await state(page),newHome) && at(await state(second),newHome),'new manual placement syncs');
  await set({sleeping:true,wakeAt:null});
  await waitFor(async()=> (await state(page)).sleeping && (await state(second)).sleeping,'explicit sleep remains shared');
  await set({hidden:true});
  await waitFor(async()=> !(await state(second)).visible,'explicit hide remains shared');
});
test('Production Calm rests; Playful explores and recovers after reduced motion and tiny viewport', {timeout:90000}, async t => {
  const {chrome, set, saved, visit, state, motion, size}=await setup(t,'calm');
  const calm=await visit();
  for(let i=0;i<8;i++){await delay(1000); assert.ok(!(await state(calm)).walking,'Calm should not immediately roam');}
  await set({activity:'playful'});
  const page=await visit();
  const before=await state(page);
  await waitFor(async()=> (await state(page)).walking,'Playful autonomous walk',22000);
  await delay(300);
  assert.ok(bounded(await state(page)));
  await motion(page,'reduce');
  await waitFor(async()=> !(await state(page)).walking,'reduced motion interrupts autonomous walk');
  const held=await state(page);
  await delay(1600);
  const later=await state(page);
  assert.equal(later.x,held.x);
  assert.equal(later.y,held.y);
  await size(page,160,140);
  await waitFor(async()=> {const p=await state(page); return p.width===160 && bounded(p);},'tiny viewport clamped');
  await motion(page,'no-preference');
  await delay(1200);
  assert.ok(!(await state(page)).walking);
  await size(page,1200,800);
  await waitFor(async()=> (await state(page)).walking,'routine resumes after interruption/resize',25000);
  await chrome.evaluate(page,'document.querySelector("textarea").focus()');
  await waitFor(async()=> {const p=await state(page);return !p.visible && !p.walking;},'Quiet Mode cancels walk while typing');
  await chrome.evaluate(page,'document.querySelector("textarea").blur()');
  await waitFor(async()=> (await state(page)).visible,'Quiet Mode restores kitten');
  assert.equal((await saved()).activity,'playful');
});
