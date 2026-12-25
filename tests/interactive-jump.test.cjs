const assert=require('node:assert/strict');
const {test}=require('node:test');
const {setTimeout:delay}=require('node:timers/promises');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');

test('A lifted yarn ball stays held; Lovebug actually jumps, lands, and recovers from midair interruption', {timeout:55000},async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));
 const home={x:.45,y:.75};
 const patch=value=>chrome.evaluate(chrome.popup,'chrome.storage.local.set('+JSON.stringify(value)+')');
 await patch({position:home,activity:'calm',surpriseGifts:false});
 const page=await chrome.openTab('about:blank'),cdp=(method,params)=>chrome.call(method,params,page.sessionId);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:1,mobile:false});
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await chrome.call('Target.activateTarget',{targetId:page.targetId});await cdp('Page.navigate',{url});
 await waitFor(()=>chrome.petShadow(page),'kitten initialized');
 const state=()=>chrome.pet(page,function(){
  const a=this.querySelector('.anchor'),k=this.querySelector('.kitten'),s=this.querySelector('.sprite'),b=this.querySelector('.toy-yarn-fixed');
  const br=b?.getBoundingClientRect(),kr=k.getBoundingClientRect(),sr=s.getBoundingClientRect(),css=getComputedStyle(s);
  return {x:parseFloat(a.style.left),y:parseFloat(a.style.top),kittyTop:kr.top,spriteTop:sr.top,asset:css.backgroundImage,
    row:css.backgroundPositionY,col:css.backgroundPositionX,hidden:this.host.hidden,
    ball:br&&{x:br.left+br.width/2,y:br.top+br.height/2},walking:a.classList.contains('walking')};
 }.toString());
 const input=(type,x,y,buttons)=>cdp('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons,clickCount:1});
 const launch=async()=>{
  await chrome.evaluate(chrome.popup,'document.querySelector("#btnToyNow").click()');
  return await waitFor(async()=>{const s=await state();return s.ball&&s;},'yarn appeared');
 };
 let shot=0;async function capture(){const dir=process.env.LOVEBUG_JUMP_VISUAL_DIR;if(!dir)return;const fs=require('node:fs/promises'),path=require('node:path');await fs.mkdir(dir,{recursive:true});const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(dir,String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));}
 const start=await launch(),tx=Math.round(start.x+125),liftedY=Math.round(start.y-45);
 await capture();await input('mousePressed',Math.round(start.ball.x),Math.round(start.ball.y),1);
 await input('mouseMoved',tx,liftedY,1);
 await waitFor(async()=>{const s=await state();return s.ball&&Math.abs(s.ball.x-tx)<30&&Math.abs(s.ball.y-liftedY)<30;},'ball follows upward pointer');
 const airborne=await waitFor(async()=>{const s=await state();return s.asset.includes('pet-play-hd.png')&&Math.min(s.spriteTop-start.spriteTop,s.kittyTop-start.kittyTop)<-20&&s;},'drawn jumping pose with actual upward movement',6000);
 assert.ok(airborne.y===start.y,'ground anchor is not stored midair');
 await capture();
 // Move the held prey beyond jumping reach; Lovebug should track but not leap endlessly.
 await input('mouseMoved',tx,35,1);
 await waitFor(async()=>{const s=await state();return s.ball&&s.ball.y<65;},'ball can be lifted near viewport top');
 await waitFor(async()=> Math.abs((await state()).kittyTop-start.kittyTop)<2,'first leap lands while ball is high',4000);
 await delay(1400);
 assert.ok(Math.abs((await state()).kittyTop-start.kittyTop)<2,'unreachable ball does not cause repeated leaps');
 await input('mouseMoved',tx,liftedY,1);
 await waitFor(async()=>{const s=await state();return Math.min(s.spriteTop-start.spriteTop,s.kittyTop-start.kittyTop)<-20;},'lowering prey rearms jump',6000);
 await input('mouseReleased',tx,liftedY,0);
 await waitFor(async()=>{const s=await state();return s.ball&&s.ball.y>liftedY+65||!s.ball;},'released ball falls or is caught',5000);
 await waitFor(async()=> !(await state()).ball,'play completes',16000);
 const landed=await state();assert.equal(landed.y,start.y);assert.ok(Math.abs(landed.kittyTop-start.kittyTop)<2,'kitten returns to ground');
 assert.deepEqual(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("position").then(s=>s.position)'),home);
 await capture();
 const second=await launch(),tx2=Math.round(second.x+125);
 await input('mousePressed',Math.round(second.ball.x),Math.round(second.ball.y),1);
 await input('mouseMoved',tx2,Math.max(20,Math.round(second.y-45)),1);
 await waitFor(async()=>{const s=await state();return s.asset.includes('pet-play-hd.png')&&Math.min(s.spriteTop-second.spriteTop,s.kittyTop-second.kittyTop)<-20;},'jump can start again',6000);
 await patch({hidden:true});
 await waitFor(async()=>{const s=await state();return s.hidden&&!s.ball&&!s.asset.includes('pet-play-hd.png');},'Hide cancels midair pose and toy');
 await input('mouseReleased',tx2,Math.max(20,Math.round(second.y-45)),0);
 await patch({hidden:false});await waitFor(async()=>!(await state()).hidden,'Show recovers');assert.ok(Math.abs((await state()).kittyTop-second.kittyTop)<2,'no stuck midair transform');
});
