const assert=require('node:assert/strict');
const {test}=require('node:test');
const {setTimeout:delay}=require('node:timers/promises');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');

test('Gentle real cursor strokes lean toward the hand, reward once, and honor opt-in purr and interruptions', {timeout:60000}, async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));
 const home={x:.45,y:.76};
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({happiness:70,activity:"calm",surpriseGifts:false,position:'+JSON.stringify(home)+'})');
 assert.equal(await chrome.evaluate(chrome.popup,'document.querySelector("#purrEnabled").checked'),false,'Sound is off by default');
 const page=await chrome.openTab('about:blank'),cdp=(method,params)=>chrome.call(method,params,page.sessionId);
 const audio=[];chrome.call.onEvent(e=>{if(e.sessionId===page.sessionId&&e.method.startsWith('WebAudio.'))audio.push(e);});
 await cdp('WebAudio.enable');await cdp('Emulation.setDeviceMetricsOverride',{width:1200,height:800,deviceScaleFactor:2,mobile:false});
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await chrome.call('Target.activateTarget',{targetId:page.targetId});await cdp('Page.navigate',{url});
 await waitFor(()=>chrome.petShadow(page),'initialized kitten');
 const state=()=>chrome.pet(page,function(){const a=this.querySelector('.anchor'),k=this.querySelector('.kitten'),s=this.querySelector('.sprite'),g=this.querySelector('.gesture'),r=k.getBoundingClientRect(),c=getComputedStyle(s);return {stroke:a.classList.contains('stroking'),pos:c.backgroundPosition,image:c.backgroundImage,transform:getComputedStyle(g).transform,x:parseFloat(a.style.left),y:parseFloat(a.style.top),rect:{x:r.x,y:r.y,w:r.width,h:r.height},panel:this.querySelector('.panel').hidden};}.toString());
 const coords=async(fx,fy=.42)=>{const r=(await state()).rect;return {x:Math.round(r.x+r.w*fx),y:Math.round(r.y+r.h*fy)};};
 async function move(fx,fy){await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...await coords(fx,fy),button:'none',buttons:0});}
 async function sweep(){for(const x of [.32,.38,.44,.50,.56,.62,.68,.62,.56,.50,.44,.38,.32,.38,.44,.50,.56,.62,.68]){await move(x,.42);await delay(48);}}
 async function away(){await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:30,y:200,button:'none',buttons:0});}
 async function click(){const p=await coords(.50,.42); await cdp('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',buttons:1,clickCount:1});await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',buttons:0,clickCount:1});await delay(300);}
 const visual=process.env.LOVEBUG_STROKE_VISUAL_DIR;let shot=0;
 async function capture(){if(!visual)return;const fs=require('node:fs/promises'),path=require('node:path');await fs.mkdir(visual,{recursive:true});const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(visual,String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));}
 const original=await state();
 await move(.32,.42);await delay(280);await move(.68,.42);await delay(500);assert.equal((await state()).stroke,false,'A single passing motion does not pet her');
 await away();await sweep();const right=await waitFor(async()=>{const s=await state();return s.stroke&&s.pos==='-384px 0px'&&s;},'responsive lean toward right');assert.match(right.image,/pet-gestures-hd\.png/);assert.equal(right.transform,'none');await capture();
 for(const x of [.62,.56,.50,.44,.38,.32]){await move(x,.42);await delay(45);}
 const left=await waitFor(async()=>{const s=await state();return s.stroke&&s.pos==='-192px 0px'&&s;},'responsive lean toward left');assert.equal(left.x,original.x);assert.equal(left.y,original.y);await capture();
 assert.equal(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("happiness").then(s=>s.happiness)'),75,'One +5 reward for continuous strokes');
 assert.equal(audio.filter(e=>e.method==='WebAudio.contextCreated').length,0,'Visual strokes cannot create audio by default');
 await away();await waitFor(async()=>!(await state()).stroke,'leaving ends stroke');assert.deepEqual(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("position").then(s=>s.position)'),home);
 await sweep();assert.equal(await chrome.evaluate(chrome.popup,'chrome.storage.local.get("happiness").then(s=>s.happiness)'),75,'Reward cooldown avoids scrubbing spam');await away();
 await chrome.evaluate(chrome.popup,'document.querySelector("#purrEnabled").click()');await waitFor(()=>chrome.evaluate(chrome.popup,'chrome.storage.local.get("purrEnabled").then(s=>s.purrEnabled===true)'),'purr opt-in persisted');
 await sweep();assert.equal(audio.filter(e=>e.method==='WebAudio.contextCreated').length,0,'Opt-in alone does not bypass the page gesture requirement');await away();
 await click();assert.equal((await state()).panel,false,'Normal click still opens menu');await click();assert.equal((await state()).panel,true,'Normal click closes menu');await away();
 await sweep();await waitFor(()=>audio.some(e=>e.method==='WebAudio.audioNodeCreated'&&e.params.node.nodeType==='AudioBufferSource'),'opted-in trusted pet click unlocks purr graph',5000);
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({purrEnabled:false})');await waitFor(()=>chrome.evaluate(chrome.popup,'document.querySelector("#purrEnabled").checked===false'),'toggle sync from storage');await waitFor(()=>audio.some(e=>e.method==='WebAudio.contextWillBeDestroyed'||e.method==='WebAudio.contextChanged'&&e.params.context.contextState==='closed'),'context closed on disable');
 await away();await sweep();assert.equal((await state()).stroke,true);await chrome.evaluate(page,'document.querySelector("textarea").focus()');await waitFor(async()=>!(await state()).stroke,'quiet editing cancels stroke');await chrome.evaluate(page,'document.activeElement.blur()');await waitFor(()=>chrome.evaluate(page,'document.activeElement===document.body'),'page no longer editing');await away();
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await sweep();assert.equal((await state()).stroke,false,'Reduced motion disables the animated stroke');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});await away();await sweep();assert.equal((await state()).stroke,true);await chrome.evaluate(chrome.popup,'chrome.storage.local.set({sleeping:true})');await waitFor(async()=>!(await state()).stroke,'sleep cancels stroke');
});
