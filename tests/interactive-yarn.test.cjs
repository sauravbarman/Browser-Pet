const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

test('Player-controlled yarn follows the pointer; Lovebug chases, reverses, releases and preserves the manual home', {timeout:50000}, async t=>{
  const url=await localPage(t);
  const chrome=await openChrome(await disposableProfile(t));
  const home={x:.4,y:.75};
  await chrome.evaluate(chrome.popup,'chrome.storage.local.set('+JSON.stringify({position:home,activity:'calm',surpriseGifts:false})+')');
  const page=await chrome.openTab('about:blank');
  const cdp=(method,params)=>chrome.call(method,params,page.sessionId);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:1,mobile:false});
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await chrome.call('Target.activateTarget',{targetId:page.targetId});
  await cdp('Page.navigate',{url});
  await waitFor(()=>chrome.petShadow(page),'unpacked kitten initialized');
  const state=()=>chrome.pet(page,function(){
    const a=this.querySelector('.anchor'), ball=this.querySelector('.toy-yarn-fixed');
    const b=ball?.getBoundingClientRect();
    return {x:parseFloat(a.style.left),y:parseFloat(a.style.top),focused:document.hasFocus(),walking:a.classList.contains('walking'),held:ball?.classList.contains('yarn-held'),
      ball:b&&{x:b.left+b.width/2,y:b.top+b.height/2,width:b.width,pointer:getComputedStyle(ball).pointerEvents}};
  }.toString());
  const pointer=async(type,x,y,buttons)=>cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons,clickCount:1});
  await chrome.evaluate(chrome.popup,'document.querySelector("#btnToyNow").click()');
  await waitFor(()=>chrome.evaluate(chrome.popup,'document.querySelector("#status").textContent.includes("Playtime started")'),"popup confirms toy");
  const first=await waitFor(async()=>{const s=await state();return s.ball&&s;},'interactive yarn appears');
  assert.equal(first.ball.pointer,'auto','only toy receives pointer events');
  const by=Math.round(first.ball.y);
  const captureDir=process.env.LOVEBUG_INTERACTIVE_VISUAL_DIR;
  let shot=0;
  async function capture(){
    if(!captureDir)return;
    const fs=require('node:fs/promises'), path=require('node:path');
    await fs.mkdir(captureDir,{recursive:true});
    const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await fs.writeFile(path.join(captureDir, String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));
  }
  await capture();
  await pointer('mousePressed',Math.round(first.ball.x),by,1);
  await pointer('mouseMoved',1070,by,1);
  await waitFor(async()=>{const s=await state();return s.ball&&Math.abs(s.ball.x-1070)<30;},'ball follows pointer right');
  const right=await waitFor(async()=>{const s=await state();return s.x>first.x+35&&s;},'kitten moves right toward toy',6000);
  assert.ok(right.x<=1008&&right.y>=0&&right.y<=608,'cat stays bounded');
  await capture();
  await pointer('mouseMoved',120,by,1);
  await waitFor(async()=>{const s=await state();return s.ball&&Math.abs(s.ball.x-120)<30;},'ball follows pointer left');
  await waitFor(async()=>{const s=await state();return s.x<right.x-35&&s;},'kitten reverses toward relocated toy',7000);
  await capture();
  await pointer('mouseReleased',120,by,0);
  await waitFor(async()=>!(await state()).ball,'released toy is eventually cleaned up',16000);
  assert.ok(!(await state()).walking,'no lingering chase after release');
  await capture();
  assert.deepEqual(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("position").then(s=>s.position)'),home,'toy play does not alter the manual placement');
  // Start a second interaction, then interrupt through explicit Hide.
  await chrome.evaluate(chrome.popup,'document.querySelector("#btnToyNow").click()');
  const second=await waitFor(async()=>{const s=await state();return s.ball&&s;},'second yarn appears');
  await pointer('mousePressed',Math.round(second.ball.x),Math.round(second.ball.y),1);
  await pointer('mouseMoved',850,Math.round(second.ball.y),1);
  await chrome.evaluate(chrome.popup,'chrome.storage.local.set({hidden:true})');
  await waitFor(async()=>!(await state()).ball,'Hide cancels active drag and chase');
  await pointer('mouseReleased',850,Math.round(second.ball.y),0);
  await chrome.evaluate(chrome.popup,'chrome.storage.local.set({hidden:false})');
  await waitFor(async()=> chrome.evaluate(page,'!document.querySelector("little-lovebug").hidden'),'Show recovers');
  await chrome.evaluate(chrome.popup,'document.querySelector("#btnToyNow").click()');
  await waitFor(async()=> (await state()).ball,'toy can be started after cancellation');
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await waitFor(async()=>!(await state()).ball,'reduced motion cancels toy');
});
