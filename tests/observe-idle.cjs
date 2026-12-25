// Opt-in real-time check. The regular Node test suite excludes this file.
const assert = require('node:assert/strict');
const { writeFile } = require('node:fs/promises');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { localPage, openChrome, disposableProfile } = require('./chrome-fixture.cjs');

const duration = 600000;
test('Observe the unpacked extension for ten real minutes', { timeout: duration + 45000 }, async t => {
  const url = await localPage(t);
  const chrome = await openChrome(await disposableProfile(t));
  const page = await chrome.openTab('about:blank');
  const cdp = (method, params) => chrome.call(method, params, page.sessionId);
  const exceptions = [];
  chrome.call.onEvent(event => {
    if (event.sessionId !== page.sessionId) return;
    if (event.method === 'Runtime.exceptionThrown') {
      const error = event.params.exceptionDetails;
      exceptions.push(error.exception?.description ?? error.text);
    } else if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') {
      exceptions.push(event.params.entry.text);
    } else if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'warning') {
      const message = event.params.args.map(arg => arg.value ?? arg.description).join(' ');
      if (message.includes('Little Lovebug')) exceptions.push(message);
    }
  });
  await cdp('Runtime.enable');
  await cdp('Log.enable');
  await cdp('Performance.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await chrome.call('Target.activateTarget', { targetId: page.targetId });
  await cdp('Page.navigate', { url });
  await chrome.pet(page, function () {
    const pet = this;
    const anchor = pet.querySelector('.anchor');
    const host = pet.host;
    const start = performance.now();
    const events = [];
    window.observation = { events, start };
    function sample() {
      const active = ['waking', 'sleeping', 'gift-active', 'peeking', 'walking', 'grooming', 'yawning',
        'tail-swish', 'curious-left', 'curious-right', 'feeding', 'petting'].filter(name => anchor.classList.contains(name));
      for (const name of ['yarn', 'butterfly', 'heart']) {
        if (pet.querySelector('.toy-' + name)) active.push('toy-' + name);
      }
      if (!pet.querySelector('.bubble').hidden) active.push('note');
      const visible = !host.hidden && !document.hidden && host.isConnected;
      const signature = visible + ':' + active.join(',');
      if (events.at(-1)?.signature !== signature) {
        events.push({ ms: Math.round(performance.now() - start), signature, visible, active });
      }
    }
    const observer = new MutationObserver(sample);
    observer.observe(pet, { attributes: true, childList: true, subtree: true, attributeFilter: ['class', 'hidden'] });
    observer.observe(host, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', sample);
    sample();
  }.toString());

  async function resources() {
    const { metrics } = await cdp('Performance.getMetrics');
    const values = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
    const { processInfo } = await chrome.call('SystemInfo.getProcessInfo');
    return {
      heapBytes: values.JSHeapUsedSize,
      rendererTaskSeconds: values.TaskDuration,
      processCpu: Object.fromEntries(processInfo.map(process => [process.id, process.cpuTime]))
    };
  }
  const samples = [await resources()];
  const start = process.hrtime.bigint();
  while (Number(process.hrtime.bigint() - start) / 1e6 < duration) {
    const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
    await delay(Math.max(0, Math.min(15000, duration - elapsed)));
    samples.push(await resources());
  }
  const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
  const observation = await chrome.evaluate(page, '({ events: observation.events, end: performance.now() - observation.start })');
  const events = observation.events;
  const counts = {};
  let eligibleGap = 0;
  let napStart;
  const napDurations = [];
  for (const [index, event] of events.entries()) {
    const end = events[index + 1]?.ms ?? observation.end;
    const previous = events[index - 1]?.active ?? [];
    if (event.visible && event.active.length === 0) eligibleGap = Math.max(eligibleGap, end - event.ms);
    for (const action of event.active) {
      if (!previous.includes(action)) counts[action] = (counts[action] ?? 0) + 1;
    }
    if (event.active.includes('sleeping')) napStart ??= event.ms;
    else if (napStart !== undefined) {
      napDurations.push(event.ms - napStart);
      napStart = undefined;
    }
  }
  let chromeCpuSeconds = 0;
  for (const [index, sample] of samples.entries()) {
    if (!index) continue;
    for (const [pid, seconds] of Object.entries(sample.processCpu)) {
      chromeCpuSeconds += Math.max(0, seconds - (samples[index - 1].processCpu[pid] ?? 0));
    }
  }
  const report = {
    browser: (await chrome.call('Browser.getVersion')).product,
    version: await chrome.evaluate(chrome.popup, 'chrome.runtime.getManifest().version'),
    activity: await chrome.evaluate(chrome.popup, 'chrome.storage.local.get({activity:"normal"}).then(state=>state.activity)'),
    elapsedMs: Math.round(elapsed),
    continuousVisibility: events.every(event => event.visible),
    maxEligibleInactivityMs: Math.round(eligibleGap),
    counts,
    napDurationsMs: napDurations,
    sleepingAtEnd: napStart !== undefined,
    exceptions,
    resourceSamples: samples.length,
    peakSampledRendererHeapBytes: Math.max(...samples.map(sample => sample.heapBytes)),
    rendererTaskSeconds: samples.at(-1).rendererTaskSeconds - samples[0].rendererTaskSeconds,
    chromeProcessCpuSecondsApprox: chromeCpuSeconds,
    events
  };
  if (process.env.LOVEBUG_IDLE_REPORT) await writeFile(process.env.LOVEBUG_IDLE_REPORT, JSON.stringify(report, null, 2) + '\n');
  const { events: _events, ...summary } = report;
  console.log(JSON.stringify(summary, null, 2));
  assert.ok(elapsed >= duration && report.continuousVisibility, 'The tab stayed visible for ten minutes');
  assert.deepEqual(exceptions, []);
  assert.ok(eligibleGap <= 16500, 'Normal idle gap stayed within the 14s maximum plus watchdog tolerance');
  for (const action of ['grooming', 'yawning', 'tail-swish', 'waking']) assert.ok(counts[action], action + ' was observed');
  assert.ok((counts['curious-left'] ?? 0) + (counts['curious-right'] ?? 0) > 0, 'Curiosity was observed');
  assert.ok(napDurations.length >= 2 && napDurations.every(ms => ms <= 19000), 'At least two naps ended on time');
});
