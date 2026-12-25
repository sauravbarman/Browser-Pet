const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

test('HD artwork and distance-driven gait render all eight walk frames and drawn turns in real Chrome at 2x DPR', {timeout:60000}, async t=>{
  const url=await localPage(t);
  const chrome=await openChrome(await disposableProfile(t));
  await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"normal",surpriseGifts:false,position:{x:.9,y:.83}})');
  const page=await chrome.openTab('about:blank');
  const cdp=(method,params)=>chrome.call(method,params,page.sessionId);
  const errors=[];
  chrome.call.onEvent(e=>{
    if(e.sessionId===page.sessionId && e.method==='Runtime.exceptionThrown') errors.push(e.params.exceptionDetails.text);
  });
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:2,mobile:false});
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await chrome.call('Target.activateTarget',{targetId:page.targetId});
  await cdp('Page.navigate',{url});
  await chrome.pet(page,function(){
    const a=this.querySelector('.anchor'),sprite=this.querySelector('.sprite');
    window.hdEvents=[];
    let last='';
    const sample=()=>{
      const css=getComputedStyle(sprite);
      const key=[a.classList.contains('walking'),a.classList.contains('gait-sync'),css.backgroundPositionX,css.backgroundPositionY].join(':');
      if(key!==last){
        last=key;
        window.hdEvents.push({at:performance.now(),x:parseFloat(a.style.left),y:parseFloat(a.style.top),
          moving:a.classList.contains('walking'),gait:a.classList.contains('gait-sync'),col:css.backgroundPositionX,row:css.backgroundPositionY});
      }
      requestAnimationFrame(sample);
    };
    sample();
  }.toString());
  const imageInfo=await chrome.pet(page,function(){
    const s=this.querySelector('.sprite');const css=getComputedStyle(s);
    return {url:css.backgroundImage,logical:css.backgroundSize,dpr:devicePixelRatio};
  }.toString());
  assert.match(imageInfo.url,/pet-sprites-hd\.png/);
  assert.equal(imageInfo.logical,'768px 1920px'); assert.equal(imageInfo.dpr,2);
  const dir=process.env.LOVEBUG_HD_VISUAL_DIR;
  let index=0;
  async function screenshot(){
    if(!dir)return;
    const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile(join(dir,String(index++).padStart(4,'0')+'.png'),Buffer.from(data,'base64'));
  }
  if(dir) await mkdir(dir,{recursive:true});
  await screenshot();
  await waitFor(()=>chrome.nodeInPet(page,'.walking.gait-sync'),'HD autonomous walk',30000);
  for(let n=0;n<90;n++){
    await screenshot();
    if(!(await chrome.nodeInPet(page,'.walking'))) break;
    await delay(dir?65:60);
  }
  await waitFor(async()=> !(await chrome.nodeInPet(page,'.walking')),'HD walk completion',10000);
  await screenshot();
  const events=await chrome.evaluate(page,'window.hdEvents');
  const walking=events.filter(e=>e.gait && e.moving);
  const gait=walking.filter(e=>['-384px','-960px'].includes(e.row));
  const unique=new Set(gait.map(e=>e.row+':'+e.col));
  assert.equal(unique.size,8,'all eight distinct step poses render');
  assert.ok(walking.some(e=>e.row==='-1152px'),'drawn turns render');
  assert.ok(gait.every(e=>e.x>=0 && e.x<=808.01 && e.y>=0 && e.y<=508.01),'walk stays bounded');
  assert.ok(events.some(e=>!e.moving&&!e.gait),'walk class and gait cleared');
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  const reduced=await chrome.pet(page,function(){return getComputedStyle(this.querySelector('.sprite')).animationName;}.toString());
  assert.equal(reduced,'none');assert.deepEqual(errors,[]);
  if(dir)await writeFile(join(dir,'gait.json'),JSON.stringify({imageInfo,events,uniqueGaitFrames:unique.size,errors},null,2));
  console.log('HD gait observed '+unique.size+' distinct step frames and drawn turns; errors '+errors.length);
});
