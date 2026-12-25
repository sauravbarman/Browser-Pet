const assert=require('node:assert/strict');
const {test}=require('node:test');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');
test('Drawn affection, floor swat and flying-toy reach use distinct animation states in actual Chrome', {timeout:45000},async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"calm",surpriseGifts:false,position:{x:.45,y:.77}})');
 const page=await chrome.openTab('about:blank'),cdp=(method,params)=>chrome.call(method,params,page.sessionId);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:2,mobile:false});
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await chrome.call('Target.activateTarget',{targetId:page.targetId});await cdp('Page.navigate',{url});
 await waitFor(()=>chrome.petShadow(page),'unpacked kitten ready');
 const state=()=>chrome.pet(page,function(){
  const a=this.querySelector('.anchor'),s=this.querySelector('.sprite'),g=this.querySelector('.gesture'),css=getComputedStyle(s);
  return {classes:[...a.classList],name:css.animationName,pos:css.backgroundPosition,image:css.backgroundImage,gt:getComputedStyle(g).transform};
 }.toString());
 const pet=()=>chrome.pet(page,function(){this.querySelector('.kitten').dispatchEvent(new MouseEvent('dblclick'));}.toString());
 const toy=kind=>chrome.evaluate(chrome.popup,'(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return chrome.tabs.sendMessage(tab.id,{type:"lovebug:quick-action",action:"toy",toyKind:'+JSON.stringify(kind)+'});})()');
 const visual=process.env.LOVEBUG_GESTURE_VISUAL_DIR;let shot=0;
 async function capture(){if(!visual)return;const fs=require('node:fs/promises'),path=require('node:path');await fs.mkdir(visual,{recursive:true});const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(visual,String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));}
 await pet();const happy=await state();assert.match(happy.name,/^hd-pet-/);assert.match(happy.image,/pet-gestures-hd\.png/);assert.equal(happy.gt,'none');await capture();
 await pet();const second=await state();assert.match(second.name,/^hd-pet-/);assert.notEqual(second.name,happy.name);
 // Each quick action is an actual extension message; it cancels the preceding reaction/toy.
 await toy('yarn');
 const bat=await waitFor(async()=>{const s=await state();return s.name==='hd-paw-bat'&&s.pos==='-384px -384px'&&s;},'drawn swat contact',9000);
 assert.match(bat.image,/pet-gestures-hd\.png/);assert.equal(bat.gt,'none');await capture();
 await toy('butterfly');const reach=await waitFor(async()=>{const s=await state();return s.name==='hd-toy-reach'&&s.pos==='-384px -576px'&&s;},'butterfly reach',6000);
 assert.match(reach.image,/pet-gestures-hd\.png/);assert.equal(reach.gt,'none');await capture();
 await toy('heart');await waitFor(async()=>{const s=await state();return s.name==='hd-toy-reach'&&s.pos==='-384px -576px';},'heart reach before burst',6000);await capture();
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await waitFor(async()=> !(await state()).classes.some(c=>c.startsWith('reach-')),'reduced motion cancels reach');
 await pet();const still=await state();assert.match(still.image,/pet-gestures-hd\.png/);assert.equal(still.name,'none');assert.equal(still.pos,'-576px 0px');
});
