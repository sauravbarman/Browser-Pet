const assert=require('node:assert/strict');
const {test}=require('node:test');
const {setTimeout:delay}=require('node:timers/promises');
const {localPage,openChrome,disposableProfile,waitFor}=require('./chrome-fixture.cjs');
test('Hidden background tab does not eagerly decode optional art; visible focused tab mounts and warms it', {timeout:25000},async t=>{
 const url=await localPage(t),chrome=await openChrome(await disposableProfile(t));
 await chrome.evaluate(chrome.popup,'chrome.storage.local.set({activity:"calm",surpriseGifts:false})');
 const front=await chrome.openTab('about:blank'),background=await chrome.openTab('about:blank');
 const requests=[];
 chrome.call.onEvent(e=>{if(e.sessionId===background.sessionId&&e.method==='Network.requestWillBeSent')requests.push(e.params.request.url);});
 await chrome.call('Network.enable',{},background.sessionId);
 await chrome.call('Target.activateTarget',{targetId:front.targetId});
 await chrome.call('Page.navigate',{url},background.sessionId);
 await waitFor(()=>chrome.evaluate(background,'document.readyState === "complete"'),'background page loaded');
 const visibility=await chrome.evaluate(background,'({hidden:document.hidden,focus:document.hasFocus()})');
 assert.equal(visibility.focus,false,'background tab has no focus');
 await delay(450);
 const assets=()=>chrome.evaluate(background,'performance.getEntriesByType("resource").map(x=>x.name)');
 const observed=()=>assets().then(p=>[...new Set([...requests,...p])]);
 const optional=/pet-(play|eat|gestures|rest|pickup|box)-hd\.png/;
 const initial=await observed();
 // Chrome may defer document_idle content scripts entirely in a hidden tab.
 assert.equal(initial.filter(x=>optional.test(x)).length,0,'optional action atlases were not eagerly requested in background');
 await chrome.call('Target.activateTarget',{targetId:background.targetId});
 await waitFor(()=>chrome.petShadow(background),'base kitten initializes on activation',10000);
 await waitFor(async()=> (await observed()).filter(x=>optional.test(x)).length>=6,'active tab prewarms optional art',12000);
 assert.equal(await chrome.evaluate(background,'document.hasFocus()'),true);
});
