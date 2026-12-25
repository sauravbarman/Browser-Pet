const assert=require('node:assert/strict');
const {test}=require('node:test');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');
test('Four authentic sleep postures and tail swish render actual drawn rest atlas; reduced motion and wake preserved', {timeout:45000},async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"calm",surpriseGifts:false})');
 async function visit(){
  const page=await chrome.openTab('about:blank'),cdp=(method,params)=>chrome.call(method,params,page.sessionId);let context;
  chrome.call.onEvent(event=>{if(event.sessionId===page.sessionId&&event.method==='Runtime.executionContextCreated'&&event.params.context.name==='Little Lovebug')context=event.params.context.id;});
  await cdp('Runtime.enable');await cdp('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:2,mobile:false});
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await chrome.call('Target.activateTarget',{targetId:page.targetId});await cdp('Page.navigate',{url});
  await waitFor(()=>chrome.petShadow(page),'kitten loaded');await waitFor(()=>context,'extension isolated context');
  const random=n=>cdp('Runtime.evaluate',{contextId:context,expression:'Math.random=()=>'+n,returnByValue:true});
  const state=()=>chrome.pet(page,function(){const a=this.querySelector('.anchor'),s=this.querySelector('.sprite'),g=this.querySelector('.gesture'),c=getComputedStyle(s);return {classes:[...a.classList],name:c.animationName,pos:c.backgroundPosition,image:c.backgroundImage,transform:getComputedStyle(g).transform,overlay:!!this.querySelector('.sleep-paw-overlay,.sleep-belly-marks')};}.toString());
  const care=label=>chrome.pet(page,function(label){if(this.querySelector('.panel').hidden)this.querySelector('.kitten').click();[...this.querySelectorAll('.actions button')].find(b=>b.textContent===label).click();}.toString(),label);
  return {page,cdp,random,state,care};
 }
 let shot=0;async function capture(cdp){const dir=process.env.LOVEBUG_REST_VISUAL_DIR;if(!dir)return;const fs=require('node:fs/promises'),path=require('node:path');await fs.mkdir(dir,{recursive:true});const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(dir,String(shot++).padStart(3,'0')+'.png'),Buffer.from(data,'base64'));}
 const a=await visit();
 const chosen=[];
 for(const [random,pose,pos] of [[0,'curled','0px 0px'],[0,'side','-384px 0px'],[.75,'face','0px -192px'],[.999,'belly','-384px -192px']]){
  await a.random(random);
  await a.care('Sleep');const s=await waitFor(async()=>{const v=await a.state();return v.classes.includes('sleep-'+pose)&&v;},'manual Sleep '+pose);
  assert.match(s.image,/pet-rest-hd\.png/);assert.equal(s.name,'hd-sleep-'+pose);assert.equal(s.pos,pos);assert.equal(s.transform,'none');assert.equal(s.overlay,false);
  chosen.push(s.pos);await capture(a.cdp);
  const st=await chrome.evaluate(chrome.popup,'chrome.storage.local.get(["sleeping","wakeAt"])');assert.equal(st.sleeping,true);assert.equal(st.wakeAt,null);
  if(pose!=='belly') {await a.care('Wake up');await waitFor(async()=>!(await a.state()).classes.includes('sleeping'),'manual wake');}
 }
 assert.equal(new Set(chosen).size,4);
 await a.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 const still=await a.state();assert.equal(still.name,'none');assert.equal(still.pos,'-384px -192px');assert.equal(still.transform,'none');assert.match(still.image,/pet-rest-hd\.png/);
 await a.care('Wake up');await waitFor(async()=>!(await a.state()).classes.includes('sleeping'),'explicit wake under reduced motion');
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"playful"})');
 const b=await visit();await b.random(.6);
 await waitFor(async()=>{const s=await b.state();return s.name==='hd-tail-swish';},'actual automated tail swish',15000);
 const tail=await b.state();assert.match(tail.image,/pet-rest-hd\.png/);assert.equal(tail.transform,'none');await capture(b.cdp);
});
