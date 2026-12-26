const test = require('node:test');
const assert = require('node:assert/strict');
const { writeFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { localPage, openChrome, disposableProfile, waitFor } = require('./chrome-fixture.cjs');

test('Mimi keeps the approved front-facing accessories but no collar or jumping bow on all eight walking poses or side turns', { timeout: 35000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  const source = await chrome.evaluate(chrome.popup, (async function(){
    const atlases = {'pet-sprites-hd.png':[1536,3840],'pet-gestures-hd.png':[1536,1536],
      'pet-rest-hd.png':[1536,1152],'pet-play-hd.png':[1536,768],'pet-eat-hd.png':[1536,768],
      'pet-pickup-hd.png':[1536,768],'pet-box-hd.png':[1536,768],'pet-sitting-hd.png':[384,384],
      'pet-icon-hd.png':[192,192]};
    const results = {};
    const pink = (pixels, minRed = 38, minBlue = 8) => {
      let n=0;
      for(let i=0;i<pixels.length;i+=4) if(pixels[i+3]>150 && pixels[i]-pixels[i+1]>minRed && pixels[i+2]-pixels[i+1]>minBlue) n++;
      return n;
    };
    for (const name of Object.keys(atlases)) {
      const im = new Image(); im.src = name; await im.decode();
      results[name] = {w:im.naturalWidth,h:im.naturalHeight};
      if(name==='pet-gestures-hd.png'){
        const canvas=document.createElement('canvas');canvas.width=384;canvas.height=384;
        const g=canvas.getContext('2d',{willReadFrequently:true});
        results[name].activeNecks=[];
        for(const row of [0,1]) for(let col=0;col<4;col++){
          g.clearRect(0,0,384,384);g.drawImage(im,col*384,row*384,384,384,0,0,384,384);
          results[name].activeNecks.push(pink(g.getImageData(60,210,256,100).data));
        }
      }
      if(name==='pet-sprites-hd.png'||name==='pet-sitting-hd.png'||name==='pet-box-hd.png') {
        const canvas=document.createElement('canvas');canvas.width=384;canvas.height=384;
        const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,384,384,0,0,384,384);
        if(name==='pet-box-hd.png') results[name].emptyBoxPink=pink(g.getImageData(0,0,384,384).data);
        else {
          results[name].collar=pink(g.getImageData(88,242,172,28).data);
          results[name].pendant=pink(g.getImageData(146,270,52,24).data,30,1);
          results[name].rightBow=pink(g.getImageData(220,80,62,52).data);
          if(name==='pet-sprites-hd.png'){
            results[name].movingNecks=[];
            results[name].movingEars=[];
            for (const row of [2,5,6]) for(let col=0;col<4;col++){
              if(row===6&&col===0) continue;
              g.clearRect(0,0,384,384);
              g.drawImage(im,col*384,row*384,384,384,0,0,384,384);
              results[name].movingNecks.push(pink(g.getImageData(180,222,116,88).data));
              results[name].movingEars.push(pink(g.getImageData(0,0,384,220).data));
            }
          }
        }
      }
    }
    return results;
  }).toString().replace(/^/,'(').concat(')()'));
  for(const [f,w,h] of [['pet-sprites-hd.png',1536,3840],['pet-gestures-hd.png',1536,1536],
    ['pet-rest-hd.png',1536,1152],['pet-play-hd.png',1536,768],['pet-eat-hd.png',1536,768],
    ['pet-pickup-hd.png',1536,768],['pet-box-hd.png',1536,768],['pet-sitting-hd.png',384,384],
    ['pet-icon-hd.png',192,192]]) {
    assert.equal(source[f].w,w,f);assert.equal(source[f].h,h,f);
  }
  for(const f of ['pet-sprites-hd.png','pet-sitting-hd.png']){
    assert.ok(source[f].collar>250,'pink collar on '+f);
    assert.ok(source[f].pendant>45,'pink name charm on '+f);
    assert.ok(source[f].rightBow>100,'right-ear pink bow on '+f);
  }
  assert.equal(source['pet-sprites-hd.png'].movingNecks.length,11);
  assert.deepEqual(source['pet-sprites-hd.png'].movingNecks,Array(11).fill(0),'no collar on either gait or side-turn poses');
  assert.equal(source['pet-sprites-hd.png'].movingEars.length,11);
  assert.ok(source['pet-sprites-hd.png'].movingEars.every(n=>n<20),'no pink bow on walking and side-turn frames');
  assert.equal(source['pet-gestures-hd.png'].activeNecks.length,8);
  assert.ok(source['pet-gestures-hd.png'].activeNecks.every(n=>n<10),'no collar fragments during entire petting and happy cycles');
  assert.equal(source['pet-box-hd.png'].emptyBoxPink,0,'empty box is not wearing accessories');
  await chrome.evaluate(chrome.popup,'chrome.storage.local.set({name:"Mimi",surpriseGifts:false,hidden:false,sleeping:false,activity:"calm",position:{x:0.8,y:0.7}})');
  const page=await chrome.openTab(url);
  await chrome.call('Target.activateTarget',{targetId:page.targetId});
  await chrome.call('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:1,mobile:false},page.sessionId);
  await chrome.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]},page.sessionId);
  await waitFor(()=>chrome.nodeInPet(page,'.kitten'),'actual pet visible');
  const rect=await chrome.pet(page,function(){
    const r=this.querySelector('.kitten').getBoundingClientRect();
    return {x:r.x,y:r.y,width:r.width,height:r.height,sprite:getComputedStyle(this.querySelector('.sprite')).backgroundImage};
  }.toString());
  assert.match(rect.sprite,/pet-sprites-hd\.png/);
  assert.equal(Math.round(rect.width),163);
  const dir=process.env.LOVEBUG_MIMI_VISUAL_DIR;
  if(dir){
    await mkdir(dir,{recursive:true});
    const {data}=await chrome.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},page.sessionId);
    await writeFile(join(dir,'mimi-actual-page-1x.png'),Buffer.from(data,'base64'));
    await chrome.call('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:2,mobile:false},page.sessionId);
    const hd=await chrome.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},page.sessionId);
    await writeFile(join(dir,'mimi-actual-page-2x.png'),Buffer.from(hd.data,'base64'));
  }
  await chrome.close();
});
