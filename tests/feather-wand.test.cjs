const assert=require('node:assert/strict');
const {test}=require('node:test');
const {setTimeout:delay}=require('node:timers/promises');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');

test('Manual feather wand waits, stalks, chases, leaps, floats and lands in a drawn catch; old yarn remains distinct', {timeout:70000},async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));const home={x:.45,y:.76};
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"calm",surpriseGifts:false,position:'+JSON.stringify(home)+'})');
 const page=await chrome.openTab('about:blank'),cdp=(method,params)=>chrome.call(method,params,page.sessionId);let context;
 chrome.call.onEvent(e=>{if(e.sessionId===page.sessionId&&e.method==='Runtime.executionContextCreated'&&e.params.context.name==='Little Lovebug')context=e.params.context.id;});
 await cdp('Runtime.enable');await cdp('Emulation.setDeviceMetricsOverride',{width:1100,height:800,deviceScaleFactor:2,mobile:false});await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await chrome.call('Target.activateTarget',{targetId:page.targetId});await cdp('Page.navigate',{url});await waitFor(()=>chrome.petShadow(page),'unpacked kitten');await waitFor(()=>context,'extension isolated context');
 const state=()=>chrome.pet(page,function(){const a=this.querySelector('.anchor'),s=this.querySelector('.sprite'),f=this.querySelector('.toy-feather'),r=f?.getBoundingClientRect(),cs=getComputedStyle(s);return {x:parseFloat(a.style.left),y:parseFloat(a.style.top),classes:[...a.classList],pose:cs.backgroundPosition,atlas:cs.backgroundImage,rise:parseFloat(a.style.getPropertyValue("--yarn-rise"))||0,feather:r&&{x:r.left,y:r.top,w:r.width,h:r.height,held:f.classList.contains('yarn-held'),caught:f.classList.contains('feather-caught'),floating:f.classList.contains('feather-floating'),svg:!!f.querySelector('svg')},yarn:!!this.querySelector('.toy-yarn')};}.toString());
 const point=(type,x,y,buttons)=>cdp('Input.dispatchMouseEvent',{type,x:Math.round(x),y:Math.round(y),button:'left',buttons,clickCount:1});
 const start=async()=>{await chrome.evaluate(chrome.popup,'document.querySelector("#btnFeatherNow").click()');return waitFor(async()=>{const s=await state();return s.feather&&s;},'feather wand appears');};
 const visual=process.env.LOVEBUG_FEATHER_VISUAL_DIR;let shot=0;async function capture(){if(!visual)return;const fs=require('node:fs/promises'),path=require('node:path');await fs.mkdir(visual,{recursive:true});const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(visual,String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));}
 const initial=await start();assert.ok(initial.feather.svg);assert.equal(initial.yarn,false);const floor=initial.feather.y;
 const stalk=await waitFor(async()=>{const s=await state();return s.classes.includes('feather-pose')&&s.pose==='0px -384px'&&s;},'observes and crouches before grab');assert.equal(stalk.x,initial.x);await capture();
 // A trusted mouse press on the actual extending handle (above the lure box) captures the wand.
 const offX=38,offY=-25;await point('mousePressed',initial.feather.x+offX,floor+offY,1);await waitFor(async()=>{const s=await state();return s.feather?.held;},'wand handle grabs');
 await point('mouseMoved',930+offX,floor+offY,1);await waitFor(async()=>{const s=await state();return Math.abs(s.feather?.x-930)<3;},'wand follows pointer right');
 const right=await waitFor(async()=>{const s=await state();return s.x>initial.x+45&&s;},'slow stalk becomes floor pursuit');await capture();
 await point('mouseMoved',130+offX,floor+offY,1);await waitFor(async()=>{const s=await state();return s.x<right.x-45&&s;},'kitten reverses after feather');
 const tap=await waitFor(async()=>{const s=await state();return s.classes.includes('feather-pose')&&s.pose==='-384px -384px'&&s;},'drawn pounce / paw contact with still held lure',9000);await capture();
 // Raise the target near the kitten; its actual parabolic jump/reach should start.
 const s=await state(),target=Math.min(1010,Math.max(40,s.x+96+25-24));await point('mouseMoved',target+offX,floor-105+offY,1);
 await waitFor(async()=>{const v=await state();return v.classes.includes('yarn-jump')&&v.atlas.includes('pet-play-hd')&&v.rise < -12;},'reachable feather causes drawn jump',6000);await capture();
 // Final reaction uses the longer held-paw variant with a deterministic random input only in test.
 await cdp('Runtime.evaluate',{contextId:context,expression:'Math.random=()=>0.1',returnByValue:true});await point('mouseReleased',target+offX,floor-105+offY,0);
 await waitFor(async()=>{const v=await state();return v.feather?.floating;},'feather drifts down after release');
 const caught=await waitFor(async()=>{const v=await state();return v.feather?.caught&&v.classes.includes('feather-pose')&&v;},'released feather caught by extended drawn paw',12000);const began=Date.now();assert.match(caught.atlas,/pet-gestures-hd/);await capture();await waitFor(async()=>!(await state()).feather,'catch fades then clears');const long=Date.now()-began;
 assert.deepEqual(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("position").then(s=>s.position)'),home,'play does not overwrite shared home');
 const second=await start();await cdp('Runtime.evaluate',{contextId:context,expression:'Math.random=()=>0.9',returnByValue:true});const f=second.feather;await point('mousePressed',f.x+24,f.y+24,1);await point('mouseReleased',f.x+24,f.y+24,0);await waitFor(async()=>{const v=await state();return v.feather?.caught;},'alternate tap catch',12000);const t0=Date.now();await waitFor(async()=>!(await state()).feather,'tap catch cleans up');const short=Date.now()-t0;assert.ok(long>short+100,`varied catch holds ${long}ms vs ${short}ms`);
 const third=await start();await point('mousePressed',third.feather.x+24,third.feather.y+24,1);await chrome.evaluate(chrome.popup,'chrome.storage.local.set({hidden:true})');await waitFor(async()=>!(await state()).feather,'Hide interrupts held wand');await chrome.evaluate(chrome.popup,'chrome.storage.local.set({hidden:false})');await waitFor(()=>chrome.evaluate(page,'document.querySelector("little-lovebug").hidden===false'),'shown again');
 await chrome.evaluate(chrome.popup,'chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>chrome.tabs.sendMessage(tab.id,{type:"lovebug:quick-action",action:"toy",toyKind:"yarn"}))');await waitFor(async()=>{const v=await state();return v.yarn&&!v.feather;},'ordinary yarn still distinct and works');
});
