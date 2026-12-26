(() => {
  'use strict';
  if (globalThis.__littleLovebug) return;
  globalThis.__littleLovebug = true;
  const PET_SIZE = 192; // Sprite cell; the visible sitting kitten is about 160px tall.
  const activityPresets = {
    calm: { gap: [16000, 24000], roam: [45000, 70000], distance: [95, 180], speed: [48, 62], play: .12, nap: [95000, 145000], noteAfter: 150000 },
    normal: { gap: [8000, 14000], roam: [12000, 23000], distance: [150, 360], speed: [65, 90], play: .46, nap: [105000, 145000], noteAfter: 90000 },
    playful: { gap: [5000, 9000], roam: [5000, 11000], distance: [230, 470], speed: [85, 125], play: .72, nap: [115000, 160000], noteAfter: 60000 }
  };
  const defaults = {
    name: 'Lovebug',
    happiness: 80,
    hidden: false,
    sleeping: false,
    wakeAt: null,
    activity: 'normal',
    position: null,
    surpriseGifts: true,
    giftFrequency: 'normal',
    giftMessages: true,
    purrEnabled: false
  };
  let state = { ...defaults }, host, root, anchor, kitten, panel, bubble, reaction, title, meter, status;
  let dragging = null, moved = false, walking = false, walkFrame = null, walkGeneration = 0;
  let activePose = null, poseTimer, reactionKind = null;
  const greetingAbsence = 110000, greetingCooldown = 300000, greetingWindow = 18000;
  let greetingForeground = false, awaySince = null, wokeWhileAway = false, lastGreetingAt = -Infinity;
  let pendingGreeting = null, greetingTimer = null, greetingPhase = null;
  let pickupTimer, draggedClick = false;
  let curiousDirection = 'right', lastPetReaction = -1;
  const petReactions = [
    { gesture: 'pet-nuzzle', symbols: ['♥', '♡', '♥'] },
    { gesture: 'pet-hop', symbols: ['♡', '✧', '♡'] },
    { gesture: 'pet-flutter', symbols: ['✦', '♥', '✧'] }
  ];
  let bubbleTimer, reactionTimer, idleTimer, lastMessage = globalThis.harness ? Date.now() : (Date.now() - 30000), previousRandomMessage, idleCount = 0;
  let actionButtons = {}, clickTimer = null;
  let toyCleanup = null, lastToyKind = null;
  let boxSession = null;
  let chasingYarn = false;
  let toyUntil = 0, walkUntil = 0, poseUntil = 0, reactionUntil = 0, bubbleUntil = 0;
  let idleDue = 0, nextNap = Date.now() + 105000;
  // Visits belong to the foreground tab, not to the shared manual placement.
  let routineStage = 'ready', nextRoamAt = Date.now() + 3500, recentStops = [];
  let roamInProgress = false;
  let nearbyPointer = null, nearbyExpiryTimer, nearbySampleAt = 0, nearbyLookAt = 0;
  let napWalk = false, napWalkTried = false;
  const between = ([min, max]) => min + Math.random() * (max - min);
  function resetRoutine(userAction = false) {
    if (userAction) clearNearbyPointer();
    if (globalThis.harness) return;
    routineStage = 'ready';
    roamInProgress = false;
    const preset = activityPresets[state.activity];
    nextRoamAt = Date.now() + (userAction ? Math.max(7000, between(preset.roam) / 2) : between(preset.roam));
  }
  let idleGestures = [];
  let quietReason = null;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let syncAtlasPrewarm;
  let stroke = null, strokeTimer, strokeRewardAt = 0, menuPendingUntil = 0;
  let purrContext = null, purrBuffer = null, purrVoice = null, purrIdleTimer;

  function stopPurr() {
    const voice = purrVoice;
    purrVoice = null;
    if (!voice) return;
    try {
      const now = voice.context.currentTime;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0, now, .012);
      voice.source.stop(now + .06);
    } catch { try { voice.source.disconnect(); } catch {} }
  }
  function releasePurr() {
    clearTimeout(purrIdleTimer);
    stopPurr();
    const context = purrContext;
    purrContext = purrBuffer = null;
    if (context) {
      try { void context.close().catch(() => {}); } catch {}
    }
  }
  function schedulePurrRelease() {
    clearTimeout(purrIdleTimer);
    if (purrContext) purrIdleTimer = setTimeout(releasePurr, 30000);
  }
  // Only a trusted mouse click may create or resume an audio context.
  function unlockPurr(e) {
    if (!state.purrEnabled || !e.isTrusted || e.detail < 1 || e.button !== 0 ||
        (e.pointerType && e.pointerType !== 'mouse') || motion.matches ||
        isResting() || !document.hasFocus() || !globalThis.AudioContext) return;
    try {
      if (!purrContext || purrContext.state === 'closed') {
        purrContext = new AudioContext();
        purrBuffer = null;
      }
      if (purrContext.state === 'suspended') void purrContext.resume().catch(() => {});
      schedulePurrRelease();
    } catch { releasePurr(); }
  }
  function playPurr() {
    const context = purrContext;
    if (!state.purrEnabled || !context || context.state !== 'running' || purrVoice) return;
    try {
      if (!purrBuffer) {
        const rate = context.sampleRate;
        const buffer = context.createBuffer(1, Math.floor(rate * 1.6), rate);
        const samples = buffer.getChannelData(0);
        const alpha = 1 - Math.exp(-2 * Math.PI * 175 / rate);
        let low = 0, smooth = 0;
        for (let i = 0; i < samples.length; i++) {
          const t = i / rate;
          low += alpha * (Math.random() * 2 - 1 - low);
          smooth += alpha * (low - smooth);
          const pulse = .72 + .28 * Math.sin(2 * Math.PI * 24 * t);
          samples[i] = smooth * pulse * (.82 + .18 * Math.sin(2 * Math.PI * 1.25 * t));
        }
        purrBuffer = buffer;
      }
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = purrBuffer;
      const now = context.currentTime;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(.16, now + .08);
      gain.gain.setValueAtTime(.16, now + 1.25);
      gain.gain.linearRampToValueAtTime(0, now + 1.58);
      source.connect(gain);
      gain.connect(context.destination);
      const voice = { source, gain, context };
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (purrVoice === voice) purrVoice = null;
      };
      source.start();
      purrVoice = voice;
      schedulePurrRelease();
    } catch { releasePurr(); }
  }

  function endStroke() {
    clearTimeout(strokeTimer);
    if (stroke?.active) {
      anchor.classList.remove('stroking');
      anchor.style.removeProperty('--stroke-x');
      stopPurr();
    }
    stroke = null;
  }
  function canStroke() {
    return !isResting() && !state.sleeping && !motion.matches && document.hasFocus() &&
      !document.fullscreenElement && !typing() && panel.hidden && bubble.hidden &&
      !dragging && !walking && (!reactionKind || greetingPhase !== null) && !toyCleanup && !chasingYarn &&
      !peekaboo && !currentGift && performance.now() >= menuPendingUntil &&
      (!activePose || activePose === 'curious-left' || activePose === 'curious-right');
  }
  function strokeFrame(column) {
    if (stroke.column === column) return;
    stroke.column = column;
    anchor.style.setProperty('--stroke-x', (-PET_SIZE * column) + 'px');
  }
  function settleStroke() {
    if (!stroke?.active || !canStroke()) { endStroke(); return; }
    stopPurr();
    strokeFrame(3);
    strokeTimer = setTimeout(() => {
      if (!stroke?.active || !canStroke()) { endStroke(); return; }
      strokeFrame(0);
      strokeTimer = setTimeout(endStroke, 120);
    }, 260);
  }
  function followStroke(e) {
    if (e.pointerType !== 'mouse' || e.isPrimary === false || e.buttons !== 0 || !canStroke()) {
      endStroke(); return;
    }
    // Map the zoomed button back to the atlas cell, excluding transparent margins.
    const rect = kitten.getBoundingClientRect();
    const x = (e.clientX - rect.left) * PET_SIZE / rect.width;
    const y = (e.clientY - rect.top) * PET_SIZE / rect.height;
    const head = ((x - 96) / 60) ** 2 + ((y - 80) / 49) ** 2 <= 1;
    const body = ((x - 96) / 49) ** 2 + ((y - 132) / 40) ** 2 <= 1;
    if (!head && !body) { endStroke(); return; }
    const now = performance.now();
    if (stroke && (stroke.id !== e.pointerId || now - stroke.last > 420)) endStroke();
    if (!stroke) {
      stroke = { id: e.pointerId, start: now, last: now, x, y, originX: x, originY: y,
        axis: null, direction: 0, extreme: 0, active: false, column: -1 };
      strokeTimer = setTimeout(endStroke, 420);
      return;
    }
    const s = stroke;
    const distance = Math.hypot(x - s.x, y - s.y);
    if (distance < 2) return;
    // Reject discontinuous jumps and rapid scrubbing. Tiny jitter cannot extend a hold.
    if (distance > 85 || distance > 18 + (now - s.last) * 1.3) {
      endStroke(); return;
    }
    s.x = x; s.y = y; s.last = now;
    clearTimeout(strokeTimer);
    if (!s.active) {
      strokeTimer = setTimeout(endStroke, 420);
      const dx = x - s.originX, dy = y - s.originY;
      if (!s.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 23) return;
        s.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        s.direction = Math.sign(s.axis === 'x' ? dx : dy);
        s.extreme = s[s.axis];
        return;
      }
      const travel = (s[s.axis] - s.extreme) * s.direction;
      if (travel > 0) s.extreme = s[s.axis];
      if (travel > -18 || now - s.start < 220) return;
      cancelGreeting();
      clearTimeout(strokeTimer);
      clearPose();
      s.active = true;
      anchor.classList.add('stroking');
      resetRoutine(true);
      if (now >= strokeRewardAt) {
        strokeRewardAt = now + 8000;
        if (state.happiness < 100) {
          state.happiness = Math.min(100, state.happiness + 5);
          render();
          void store({ happiness: state.happiness });
        }
      }
      playPurr();
    }
    strokeFrame(x < 87 ? 1 : x > 105 ? 2 : 3);
    strokeTimer = setTimeout(settleStroke, 320);
  }
  // Identify our own position notifications so a delayed storage echo cannot
  // rewind a newer drag/walk. Other tabs still receive and apply our position.
  const positionWriter = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  // ── Sleep pose state (ephemeral per-tab, not persisted) ──────────────────
  let sleepPose = null, lastSleepPose = null, sleepPoseTimer = null, dreamBubbleTimer = null, autoWakeTimer = null;
  const SLEEP_POSES = ['curled', 'side', 'face', 'belly'];
  const SLEEP_POSE_WEIGHTS = [40, 30, 20, 10]; // %

  function scheduleAutoWake(retryDelay = 0) {
    clearTimeout(autoWakeTimer);
    if (!state.sleeping || state.wakeAt === null || isResting()) return;
    autoWakeTimer = setTimeout(() => {
      if (state.sleeping && !isResting() && !dragging && panel.hidden && Date.now() >= state.wakeAt) wakePet(true);
      else scheduleAutoWake(250);
    }, Math.min(24000, Math.max(retryDelay, state.wakeAt - Date.now())));
  }

  function pickSleepPose() {
    // Weighted random selection avoiding the last pose
    const available = SLEEP_POSES.map((p, i) => ({ p, w: SLEEP_POSE_WEIGHTS[i] }))
      .filter(({ p }) => p !== lastSleepPose);
    const sum = available.reduce((s, { w }) => s + w, 0);
    let r = Math.random() * sum;
    for (const { p, w } of available) { r -= w; if (r <= 0) return p; }
    return available[available.length - 1].p;
  }

  function applySleepPose(pose) {
    if (sleepPose) anchor.classList.remove('sleep-' + sleepPose);
    sleepPose = pose;
    lastSleepPose = pose;
    if (pose) anchor.classList.add('sleep-' + pose);
  }

  function scheduleSleepPoseChange() {
    clearTimeout(sleepPoseTimer);
    if (!state.sleeping || motion.matches || isResting()) return;
    sleepPoseTimer = setTimeout(() => {
      if (!state.sleeping || motion.matches || isResting()) return;
      if (!dragging) {
        applySleepPose(pickSleepPose());
      }
      scheduleSleepPoseChange();
    }, 45000 + Math.random() * 45000);
  }

  function startSleepPose() {
    if (!state.sleeping) return;
    const pose = pickSleepPose();
    applySleepPose(pose);
    if (!motion.matches) scheduleSleepPoseChange();
  }

  function clearSleepPose() {
    clearTimeout(sleepPoseTimer);
    sleepPoseTimer = null;
    if (sleepPose) anchor.classList.remove('sleep-' + sleepPose);
    sleepPose = null;
  }

  function spawnDreamBubble() {
    if (!anchor) return;
    const symbols = ['z', 'Z', '♡', 'z', 'Z'];
    const sym = symbols[Math.floor(Math.random() * symbols.length)];
    const colors = ['#b996d1', '#f4a7c0', '#c5b8f0', '#a787b7'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const bub = document.createElement('span');
    bub.className = 'dream-bubble';
    bub.textContent = sym;
    bub.setAttribute('aria-hidden', 'true');
    const size = 12 + Math.random() * 10;
    bub.style.cssText = `font-size:${size}px;color:${color};right:${5 + Math.random() * 20}px;top:${40 + Math.random() * 20}px`;
    anchor.append(bub);
    setTimeout(() => { if (bub.isConnected) bub.remove(); }, 3000);
  }

  function scheduleDreamBubble() {
    clearTimeout(dreamBubbleTimer);
    if (!state.sleeping || motion.matches || isResting()) return;
    dreamBubbleTimer = setTimeout(() => {
      if (state.sleeping && !motion.matches && !isResting()) spawnDreamBubble();
      scheduleDreamBubble();
    }, 4000 + Math.random() * 6000);
  }

  function clean(data) {
    return {
      name: typeof data.name === 'string' ? data.name.trim().slice(0, 30) || 'Lovebug' : 'Lovebug',
      happiness: Number.isFinite(data.happiness) ? Math.max(0, Math.min(100, data.happiness)) : 80,
      hidden: data.hidden === true,
      sleeping: data.sleeping === true,
      wakeAt: data.sleeping === true && Number.isFinite(data.wakeAt) ? data.wakeAt : null,
      activity: Object.hasOwn(activityPresets, data.activity) ? data.activity : defaults.activity,
      position: data.position && Number.isFinite(data.position.x) && Number.isFinite(data.position.y) ? { x: data.position.x, y: data.position.y } : null,
      surpriseGifts: data.surpriseGifts !== false,
      giftFrequency: ['rare', 'normal', 'frequent'].includes(data.giftFrequency) ? data.giftFrequency : 'normal',
      giftMessages: data.giftMessages !== false,
      purrEnabled: data.purrEnabled === true
    };
  }
  async function save(patch, { autonomous = false } = {}) {
    if (!autonomous) cancelGreeting();
    endPickup();
    endStroke();
    if ('sleeping' in patch && !('wakeAt' in patch)) patch = { ...patch, wakeAt: null };
    // Capture the visible walk position before rendering any changed preference.
    if (stopWalk(false) && globalThis.harness) patch = { position: state.position, ...patch };
    resetRoutine(true);
    clearPose(); cancelToy(); cancelPeekaboo(true); cancelGift();
    state = clean({ ...state, ...patch }); render();
    await store(patch);
  }
  async function store(patch) {
    if (patch.position) patch = { ...patch, position: { ...patch.position, writer: positionWriter } };
    try { await chrome.storage.local.set(patch); } catch { /* Keep working in memory if storage is unavailable. */ }
  }
  function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; if (text) node.textContent = text; return node; }
  function focusedElement(a) {
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }
  function typing() {
    const a = focusedElement(root?.activeElement || document.activeElement);
    return a && (a.matches('input,textarea,select,iframe') || a.isContentEditable);
  }
  function isResting() {
    return state.hidden || document.hidden || quietReason !== null;
  }
  function syncQuiet() {
    // Keep the care menu's own field independent of webpage Quiet Mode.
    const active = document.activeElement;
    const focused = active === host ? null : focusedElement(active);
    const editing = focused && !focused.readOnly && !focused.disabled &&
      (focused.isContentEditable || focused.matches('textarea,input:not([type]),input:is([type=text],[type=search],[type=email],[type=url],[type=tel],[type=password],[type=number])'));
    const next = document.fullscreenElement ? 'fullscreen' : editing ? 'editing' : null;
    if (next === quietReason) return;
    quietReason = next;
    if (quietReason) pauseActivities();
    render();
  }
  function pauseActivities() {
    cancelGreeting();
    endStroke(); releasePurr();
    menuPendingUntil = 0;
    clearTimeout(clickTimer);
    resetRoutine(true);
    stopWalk(); stopDrag(); clearPose(); endReaction(); cancelToy(); cancelPeekaboo(true); cancelGift();
    panel.hidden = bubble.hidden = true;
    kitten.setAttribute('aria-expanded', 'false');
    clearTimeout(sleepPoseTimer);
    clearTimeout(dreamBubbleTimer);
    anchor.querySelectorAll('.dream-bubble').forEach(el => el.remove());
  }
  function position() {
    const maxX = Math.max(0, innerWidth - PET_SIZE), maxY = Math.max(0, innerHeight - PET_SIZE);
    const x = Math.max(0, Math.min(maxX, (state.position?.x ?? .97) * maxX));
    const y = Math.max(0, Math.min(maxY, (state.position?.y ?? .97) * maxY));
    anchor.style.left = `${x}px`; anchor.style.top = `${y}px`;
    if (panel.hidden && bubble.hidden) return; // Walking needs no hidden-menu layout work.
    const width = Math.min(224, Math.max(0, innerWidth - 16));
    panel.style.width = `${width}px`; bubble.style.width = `${Math.min(220, width)}px`;
    const left = Math.max(8, Math.min(innerWidth - width - 8, x + PET_SIZE - 10 - width)) - x;
    panel.style.left = bubble.style.left = `${left}px`;
    const preferAbove = y - panel.offsetHeight - 8 >= 8 || y + PET_SIZE + panel.offsetHeight + 8 > innerHeight;
    const targetPanelY = preferAbove ? Math.max(8, y - panel.offsetHeight - 8) : Math.min(innerHeight - panel.offsetHeight - 8, y + PET_SIZE + 8);
    panel.style.top = `${targetPanelY - y}px`;
    const preferBubbleAbove = y - bubble.offsetHeight - 8 >= 8 || y + PET_SIZE + bubble.offsetHeight + 8 > innerHeight;
    const targetBubbleY = preferBubbleAbove ? Math.max(8, y - bubble.offsetHeight - 8) : Math.min(innerHeight - bubble.offsetHeight - 8, y + PET_SIZE + 8);
    bubble.style.top = `${targetBubbleY - y}px`;
    panel.style.maxHeight = `${Math.max(40, innerHeight - 16)}px`; panel.style.overflowY = 'auto';
  }
  function rememberPixels(x, y) {
    const maxX = Math.max(0, innerWidth - PET_SIZE), maxY = Math.max(0, innerHeight - PET_SIZE);
    state.position = {
      x: maxX ? Math.max(0, Math.min(maxX, x)) / maxX : 0,
      y: maxY ? Math.max(0, Math.min(maxY, y)) / maxY : 0
    };
  }
  // Eight drawn walking poses follow physical distance, not a fixed timer.
  // Turns use separate drawn frames rather than squashing the whole kitten.
  let lastGaitKey = '';
  function clearGait() {
    if (!lastGaitKey) return;
    lastGaitKey = '';
    anchor.classList.remove('gait-sync');
    for (const key of ['--gait-x','--gait-y','--gait-mirror']) anchor.style.removeProperty(key);
  }
  function rampProgress(p) {
    const r = .18;
    if (p < r) return p * p / (2 * r * (1 - r));
    if (p > 1 - r) return 1 - (1 - p) ** 2 / (2 * r * (1 - r));
    return (p - r / 2) / (1 - r);
  }
  function syncGait(distance, progress, duration, facingLeft, turn = false) {
    if (globalThis.harness) return;
    let frame = Math.floor(Math.max(0, distance) / 7) % 8;
    let row = frame < 4 ? 2 : 5, column = frame % 4;
    const transition = Math.min(.22, 300 / duration);
    if (turn && progress < transition) {
      row = 6; column = Math.min(3, Math.floor(4 * progress / transition));
    } else if (turn && progress > 1 - transition) {
      row = 6; column = Math.min(3, Math.floor(4 * (1 - progress) / transition));
    }
    const mirror = facingLeft && !(row === 6 && column === 0) ? -1 : 1;
    const key = row + ':' + column + ':' + mirror;
    if (lastGaitKey === key) return;
    lastGaitKey = key;
    anchor.classList.add('gait-sync');
    anchor.style.setProperty('--gait-x', (-192 * column) + 'px');
    anchor.style.setProperty('--gait-y', (-192 * row) + 'px');
    anchor.style.setProperty('--gait-mirror', String(mirror));
  }
  function stopWalk(persist = true) {
    if (!walking) return false;
    walking = false;
    napWalk = false;
    clearGait();
    // Invalidate and cancel the old callback so it cannot affect a later walk or drag.
    walkGeneration++;
    cancelAnimationFrame(walkFrame); walkFrame = null;
    rememberPixels(parseFloat(anchor.style.left), parseFloat(anchor.style.top));
    anchor.classList.remove('walking', 'facing-left');
    position();
    // In production only manual placement is shared across tabs/restarts.
    if (persist && globalThis.harness) void store({ position: { ...state.position } });
    if (roamInProgress) resetRoutine();
    return true;
  }
  function stopDrag() {
    endPickup();
    if (!dragging) return;
    rememberPixels(parseFloat(anchor.style.left), parseFloat(anchor.style.top));
    const id = dragging.id;
    dragging = null; moved = true;
    if (kitten.hasPointerCapture(id)) kitten.releasePointerCapture(id);
    void store({ position: { ...state.position } });
  }
  function render() {
    if (!host) return;
    if (state.hidden || (state.sleeping && state.wakeAt === null)) cancelGreeting();
    if (boxSession && (isResting() || state.hidden || state.sleeping || motion.matches)) cancelToy(false);
    if (isResting() || state.sleeping) { endStroke(); releasePurr(); }
    // Track sleeping state before DOM update to detect transitions
    const wasSleeping = anchor.classList.contains('sleeping');
    const wasResting = anchor.classList.contains('paused');
    host.hidden = state.hidden || quietReason !== null;
    anchor.classList.toggle('paused', isResting());
    anchor.classList.toggle('sleeping', state.sleeping);
    // Happiness must not permanently close the eyes: blinking needs open eyes.
    // Entering sleep or hiding cancels an existing drag. An already sleeping
    // kitten may be held while its deadline or other stored preferences change.
    if ((state.sleeping && !wasSleeping) || state.hidden) stopDrag();
    if (state.sleeping || state.hidden) endReaction();
    title.textContent = state.name; status.textContent = `♥ ${state.happiness}/100 · ${state.sleeping ? 'Dreaming of you' : state.happiness >= 90 ? 'Feeling adored' : 'Happy to be here'}`;
    meter.style.width = `${state.happiness}%`;
    kitten.setAttribute('aria-label', `${state.name}, ${state.sleeping ? 'sleeping kitten. Wake and open menu' : 'open kitten menu'}`);
    if (actionButtons['Sleep'] && actionButtons['Wake up']) {
      actionButtons['Sleep'].style.display = state.sleeping ? 'none' : '';
      actionButtons['Wake up'].style.display = state.sleeping ? '' : 'none';
    }
    if (host.hidden) {
      clearTimeout(clickTimer);
      panel.hidden = bubble.hidden = true;
      kitten.setAttribute('aria-expanded', 'false');
    }
    position();
    // Handle sleeping pose transitions
    if (state.sleeping && !wasSleeping) {
      startSleepPose();
      scheduleDreamBubble();
    } else if (state.sleeping && wasResting && !isResting()) {
      scheduleSleepPoseChange();
      scheduleDreamBubble();
    } else if (!state.sleeping && wasSleeping) {
      clearSleepPose();
      clearTimeout(dreamBubbleTimer);
      dreamBubbleTimer = null;
      // Clean up any lingering dream bubble elements
      anchor.querySelectorAll('.dream-bubble').forEach(el => el.remove());
    }
    scheduleAutoWake();
    syncAtlasPrewarm?.();
  }
  function say(text) {
    if (boxSession || stroke?.active || isResting() || state.sleeping || typing() || !panel.hidden || dragging || walking || chasingYarn || activePose || reactionKind || peekaboo || currentGift) return false;
    bubble.textContent = text; bubble.hidden = false; position();
    const duration = globalThis.harness ? 7000 : 4500;
    bubbleUntil = Date.now() + duration;
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { bubble.hidden = true; }, duration);
    return true;
  }
  globalThis.__lovebugSay = say;
  function endPickup() {
    if (reactionKind === 'pickup' || reactionKind === 'landing') endReaction();
  }
  function holdPickup(x) {
    if (reactionKind !== 'pickup') return;
    const dx = x - dragging.lookX;
    if (Math.abs(dx) >= 4) {
      dragging.lookX = x;
      dragging.lookColumn = dx < 0 ? 1 : 2;
    }
    anchor.classList.remove('pickup-still');
    anchor.style.setProperty('--pickup-x', (-PET_SIZE * dragging.lookColumn) + 'px');
    clearTimeout(pickupTimer);
    pickupTimer = setTimeout(() => {
      if (reactionKind !== 'pickup' || !dragging) return;
      dragging.lookColumn = 0;
      dragging.lookX = x;
      anchor.classList.add('pickup-still');
    }, 180);
  }
  function landPickup() {
    reactionKind = 'landing';
    anchor.classList.add('landing');
    reactionUntil = Date.now() + 640;
    reactionTimer = setTimeout(endReaction, 640);
  }
  function endReaction() {
    clearTimeout(reactionTimer);
    greetingPhase = null;
    if (reactionKind === 'pickup' || reactionKind === 'landing') {
      clearTimeout(pickupTimer);
      anchor.classList.remove('pickup', 'pickup-still', 'landing');
      anchor.style.removeProperty('--pickup-x');
      reactionUntil = 0;
    }
    reactionKind = null;
    anchor.classList.remove('petting', 'feeding', 'waking');
    if (lastPetReaction !== -1) anchor.classList.remove(petReactions[lastPetReaction].gesture);
    reaction.replaceChildren();
  }
  function react(kind) {
    if (boxSession) cancelToy(false);
    endStroke();
    stopWalk(); clearPose(); cancelPeekaboo(true);
    endReaction();
    // Flush the removed feeding class so consecutive feeds restart at the sniff.
    if (kind === 'feeding' && !globalThis.harness) void anchor.offsetWidth;
    reactionKind = kind;
    anchor.classList.add(kind);
    let symbols = kind === 'feeding' ? [] : ['✧', '✦', '✧'];
    if (kind === 'petting') {
      const choices = petReactions.length - 1;
      lastPetReaction = (lastPetReaction + 1 + Math.floor(Math.random() * choices)) % petReactions.length;
      const petReaction = petReactions[lastPetReaction];
      anchor.classList.add(petReaction.gesture);
      symbols = petReaction.symbols;
    }
    for (const symbol of symbols) reaction.append(el('span', 'particle', symbol));
    reactionUntil = Date.now() + 3200;
    reactionTimer = setTimeout(finishReaction, 3200);
  }
  function finishReaction() {
    const finishGreetingStretch = greetingPhase === 'waking';
    endReaction();
    if (finishGreetingStretch && greetingAllowed() && greetingReady()) startGreetingReaction('petting');
  }
  function isGreetingForeground() {
    return document.visibilityState === 'visible' && document.hasFocus();
  }
  function greetingAllowed() {
    return isGreetingForeground() && !isResting() && !motion.matches && !typing() &&
      !document.fullscreenElement && !(state.sleeping && state.wakeAt === null);
  }
  function greetingReady() {
    return !stroke && !boxSession && !chasingYarn && performance.now() >= menuPendingUntil && canIdle();
  }
  function clearPendingGreeting() {
    clearTimeout(greetingTimer);
    greetingTimer = null;
    pendingGreeting = null;
  }
  function cancelGreeting() {
    clearPendingGreeting();
    if (greetingPhase !== null) endReaction();
  }
  function startGreetingReaction(kind) {
    react(kind);
    greetingPhase = kind;
  }
  function checkGreeting() {
    greetingTimer = null;
    if (!pendingGreeting) return;
    const now = performance.now();
    const remaining = pendingGreeting.deadline - now;
    if (remaining <= 0 || !greetingAllowed() || (state.sleeping && state.wakeAt - Date.now() >= remaining)) {
      clearPendingGreeting();
      return;
    }
    if (reactionKind === 'waking') pendingGreeting.happyOnly = true;
    if (!greetingReady()) {
      greetingTimer = setTimeout(checkGreeting, Math.min(250, remaining));
      return;
    }
    const kind = pendingGreeting.happyOnly ? 'petting' : 'waking';
    clearPendingGreeting();
    lastGreetingAt = now;
    startGreetingReaction(kind);
  }
  function syncGreetingForeground() {
    const foreground = isGreetingForeground();
    if (foreground === greetingForeground) return;
    greetingForeground = foreground;
    const now = performance.now();
    if (!foreground) {
      cancelGreeting();
      awaySince = now;
      wokeWhileAway = false;
      return;
    }
    const wasAwayLongEnough = awaySince !== null && now - awaySince >= greetingAbsence;
    const happyOnly = wokeWhileAway || state.sleeping || reactionKind === 'waking';
    awaySince = null;
    wokeWhileAway = false;
    if (!wasAwayLongEnough || now - lastGreetingAt < greetingCooldown || !greetingAllowed()) return;
    pendingGreeting = { deadline: now + greetingWindow, happyOnly };
    greetingTimer = setTimeout(checkGreeting, 0);
  }
  function pose(cls, duration) {
    if (!canIdle()) return false;
    activePose = cls;
    anchor.classList.add(cls);
    poseUntil = Date.now() + duration;
    poseTimer = setTimeout(clearPose, duration);
    return true;
  }
  function curiousLook() {
    if (pose('curious-' + curiousDirection, 1300)) {
      curiousDirection = curiousDirection === 'right' ? 'left' : 'right';
    }
  }
  function clearNearbyPointer() {
    clearTimeout(nearbyExpiryTimer);
    nearbyPointer = null;
    if (anchor?.classList.contains('nearby-look')) clearPose();
    if (napWalk) stopWalk(false);
  }
  function outsideAndNearby(x, y, rect) {
    const dx = Math.max(0, rect.left - x, x - rect.right);
    const dy = Math.max(0, rect.top - y, y - rect.bottom);
    const distance = Math.hypot(dx, dy);
    return distance > 0 && distance <= 250;
  }
  function observeNearbyPointer(e) {
    if (!e.isTrusted) return;
    if (napWalk || e.buttons !== 0) { clearNearbyPointer(); return; }
    if (e.pointerType !== 'mouse' || e.isPrimary === false) return;
    const now = performance.now();
    if (now < nearbySampleAt) return;
    nearbySampleAt = now + 250;
    if (!document.hasFocus() || document.fullscreenElement || isResting() || state.sleeping || motion.matches ||
        stroke || chasingYarn || now < menuPendingUntil || typing()) { clearNearbyPointer(); return; }
    const rect = kitten.getBoundingClientRect();
    const x = e.clientX, y = e.clientY;
    if (!outsideAndNearby(x, y, rect)) { clearNearbyPointer(); return; }
    if (!canIdle()) return;
    nearbyPointer = { x, y, expires: now + 15000 };
    clearTimeout(nearbyExpiryTimer);
    nearbyExpiryTimer = setTimeout(() => { nearbyPointer = null; }, 15000);

    const offset = x - (rect.left + rect.width / 2);
    const wallNow = Date.now();
    if (Math.abs(offset) < 12 || now < nearbyLookAt || wallNow >= nextNap ||
        (idleDue && idleDue - wallNow < 1500) || Math.random() >= .12) return;
    if (pose(offset < 0 ? 'curious-left' : 'curious-right', 1300)) {
      anchor.classList.add('nearby-look');
      nearbyLookAt = now + between([9000, 13000]);
    }
  }
  function wakePet(autonomous = false) {
    if (autonomous) {
      if (awaySince !== null) wokeWhileAway = true;
      if (pendingGreeting) pendingGreeting.happyOnly = true;
    }
    save({ sleeping: false }, { autonomous });
    react('waking');
  }
  function clearPose() {
    clearTimeout(poseTimer);
    if (activePose) anchor.classList.remove(activePose, 'nearby-look');
    if (activePose === 'batting') anchor.classList.remove('facing-left');
    activePose = null;
  }
  function cancelToy(persist = true) {
    if (!toyCleanup) return;
    const fn = toyCleanup; toyCleanup = null;
    fn(persist);
  }
  function trackToy(cleanup) {
    toyCleanup = cleanup;
    toyUntil = Date.now() + 22000;
  }
  function canIdle() {
    if (stroke?.active) return false;
    return !isResting() && !state.sleeping && !motion.matches &&
      panel.hidden && bubble.hidden && !dragging && !walking && !activePose && !reactionKind && !toyCleanup && !peekaboo && !currentGift && !typing();
  }
  function canGift() {
    if (stroke?.active) return false;
    return !isResting() && !state.sleeping &&
      panel.hidden && bubble.hidden && !dragging && !walking && !activePose && !reactionKind && !toyCleanup && !peekaboo && !currentGift &&
      !typing() && !Boolean(document.fullscreenElement);
  }
  function randomMessage() {
    const messages = globalThis.LOVEBUG_MESSAGES;
    const timePools = globalThis.LOVEBUG_TIME_MESSAGES;
    let pool = Array.isArray(messages) ? messages : [];

    // When time pools are available and not in test harness, weave in contextual time-of-day notes
    if (timePools && typeof timePools === 'object' && !globalThis.harness) {
      const hour = new Date().getHours();
      const timeKey = (hour >= 5 && hour < 12) ? 'morning'
        : (hour >= 12 && hour < 17) ? 'afternoon'
        : (hour >= 17 && hour < 21) ? 'evening'
        : 'night';
      const timeSpecific = Array.isArray(timePools[timeKey]) ? timePools[timeKey] : [];
      if (timeSpecific.length > 0) {
        // ~50% chance for time-of-day care notes, ~50% for anytime romantic notes
        pool = (Math.random() < .5 || pool.length === 0) ? timeSpecific : pool;
      }
    }

    if (!Array.isArray(pool) || pool.length === 0) return;
    const choices = pool.length > 1 ? pool.filter(message => message !== previousRandomMessage) : pool;
    const available = choices.length ? choices : pool;
    return available[Math.floor(Math.random() * available.length)];
  }
  function toyPosition() {
    // Returns pixel position of anchor for toy placement reference
    const ax = parseFloat(anchor.style.left), ay = parseFloat(anchor.style.top);
    return { ax, ay };
  }

  function clampToyX(x, w) {
    return Math.max(0, Math.min(innerWidth - w, x));
  }

  function clampToyY(y, h) {
    return Math.max(0, Math.min(innerHeight - h, y));
  }

  function playYarn(toyKind = 'yarn') {
    if (!canIdle() || motion.matches) return;
    const feather = toyKind === 'feather';

    // ── Ball is positioned in FIXED screen space so it moves independently of the cat ──
    const ay = parseFloat(anchor.style.top);
    let catX = parseFloat(anchor.style.left);
    const catFloor = ay + PET_SIZE - 26; // vertical centre of ball when on the "floor"

    // Spawn 130-200px away from cat on a random side that keeps ball on screen
    const maxX = Math.max(0, innerWidth - PET_SIZE);
    const spawnSide = catX > maxX - 60 ? -1 : catX < 60 ? 1 : (Math.random() < 0.5 ? -1 : 1);
    const spawnDist = 130 + Math.random() * 70;
    let ballX = Math.max(16, Math.min(innerWidth - 38, catX + 96 + spawnSide * spawnDist));
    const ballSize = feather ? 48 : 22;
    // The feather's lure is at (24,24) in its hitbox. The handle extends 36px above it.
    const floorY = clampToyY(feather ? catFloor - ballSize / 2 : catFloor, ballSize);
    const maxLift = feather ? Math.max(0, floorY - 36) : floorY;
    let ballY = floorY, fallSpeed = 0;
    function boundBallX(x) {
      if (!feather) return clampToyX(x, ballSize);
      // Leave room for the kitten's centre to come within one paw of either edge.
      const inset = Math.min(40, Math.max(0, (innerWidth - ballSize) / 2));
      return Math.max(inset, Math.min(innerWidth - ballSize - inset, x));
    }
    if (feather) ballX = boundBallX(ballX - ballSize / 2);

    // Ball lives in the shadow root with position:fixed so it's screen-absolute
    const ball = document.createElement('div');
    ball.className = feather ? 'toy-feather toy-yarn-fixed' : 'toy-yarn toy-yarn-fixed';
    ball.setAttribute('aria-hidden', 'true');
    if (feather) {
      ball.title = 'Drag the handle or feather. Lift for a jump and release for a catch.';
      const ns = 'http://www.w3.org/2000/svg';
      const wand = document.createElementNS(ns, 'svg');
      wand.setAttribute('viewBox', '0 0 48 84');
      wand.setAttribute('aria-hidden', 'true');
      function ink(d, fill, stroke, width) {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', d);
        path.setAttribute('fill', fill);
        path.setAttribute('stroke', stroke);
        path.setAttribute('stroke-width', String(width));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        wand.append(path);
      }
      // Lure centre (24,60) maps to the controller's (24,24).
      ink('M38 7 L16 28', 'none', '#684560', 6);
      ink('M38 7 L16 28', 'none', '#f6c58a', 3);
      ink('M39 6 L30 15', 'none', '#9562ab', 7);
      ink('M38 5 L31 12', 'none', '#e4bded', 2);
      ink('M16 28 C5 39 34 36 26 49', 'none', '#744d75', 1.8);
      ink('M26 48 Q41 47 38 61 L34 59 L35 64 Q30 70 21 73 Q27 61 26 48Z', '#79d9ce', '#397e87', 1.5);
      ink('M26 48 Q13 45 11 58 L15 57 L10 63 Q9 71 13 78 Q23 75 29 66 L26 65 L31 62 Q34 53 26 48Z', '#e990bd', '#914d82', 1.7);
      ink('M26 49 Q24 62 13 77 M22 61 L16 57 M19 68 L26 65', 'none', '#fff0db', 1.7);
      ink('M23 47 Q27 43 30 48 Q28 53 23 50Z', '#ffcf77', '#986175', 1.4);
      ball.append(wand);
    }
    ball.style.cssText = `position:fixed;left:${ballX}px;top:${ballY}px;transition:none`;
    root.append(ball);

    let done = false;
    const timers = [];
    function t(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }

    function cleanup(persist = true) {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      clearPose();
      if (chaseFrame !== null) cancelAnimationFrame(chaseFrame);
      clearJump();
      clearYarnLook();
      if (feather) clearFeatherPose();
      chaseFrame = null;
      releaseBallCapture();
      if (walking) stopWalk(persist && !chasingYarn);
      if (chasingYarn) {
        chasingYarn = false;
        clearGait();
        anchor.classList.remove('walking', 'facing-left');
        resetRoutine(true);
      }
      if (ball.isConnected) ball.remove();
    }
    // Interactive yarn owns its pointer and RAF separately from kitten dragging.
    let grip = null, chaseFrame = null, previousTime = 0, travelled = 0;
    const chaseSpeed = 180; // CSS pixels per second
    const acceleration = 960;
    let chaseVelocity = 0;
    // The existing kitten button is zoomed to .85 and aligned to the bottom.
    const kittenScale = .85;
    const maxRise = Math.max(0, Math.min(120, ay + PET_SIZE * (1 - kittenScale) - 4));
    const pawReach = 104;
    let jump = null, nextJumpAt = 0, lastLeap = null;
    const reach = feather ? 58 : 32; // Keep the wand at the extended paw, not over her face.
    let stalkLeft = 0, stillSince = 0, lastReach = null, featherBeat = null;
    let stillX = ballX, stillY = ballY, catchSide = 0;
    trackToy(cleanup);

    function ownsYarn() {
      return !done && toyCleanup === cleanup;
    }

    function canChaseYarn() {
      return ball.isConnected && !isResting() && document.hasFocus() &&
        !document.fullscreenElement && !state.sleeping && !motion.matches &&
        panel.hidden && !dragging && !reactionKind && !typing();
    }

    function releaseBallCapture() {
      if (!grip) return;
      const id = grip.id;
      grip = null; // Normal release can itself dispatch lostpointercapture.
      ball.classList.remove('yarn-held');
      if (ball.hasPointerCapture(id)) ball.releasePointerCapture(id);
    }

    function moveBall(e) {
      if (!grip || e.pointerId !== grip.id || !Number.isFinite(e.clientX)) return;
      const nextX = boundBallX(e.clientX - grip.offset);
      if (Number.isFinite(e.clientY)) {
        ballY = Math.max(floorY - maxLift, Math.min(floorY, e.clientY - grip.offsetY));
        ball.style.top = ballY + 'px';
      }
      const radians = (nextX - grip.startX) / (ballSize / 2);
      ballX = nextX;
      ball.style.left = ballX + 'px';
      if (feather) {
        if (Math.hypot(ballX - stillX, ballY - stillY) >= 4) {
          stillX = ballX;
          stillY = ballY;
          stillSince = performance.now();
        }
        if (lastReach && Math.hypot(ballX - lastReach.x, ballY - lastReach.y) >= 40) lastReach = null;
      } else ball.style.transform = `${grip.rotation} rotate(${radians}rad)`;
    }

    function clearYarnLook() {
      anchor.classList.remove('yarn-look-up');
      anchor.style.removeProperty('--yarn-look-mirror');
    }

    function clearJump() {
      if (!jump) return;
      jump = null;
      anchor.classList.remove('yarn-jump');
      for (const key of ['--yarn-pose', '--yarn-rise', '--yarn-mirror']) {
        anchor.style.removeProperty(key);
      }
    }

    function drawJump(frame, rise = 0) {
      if (jump.frame !== frame) {
        jump.frame = frame;
        const x = -(frame % 4) * PET_SIZE;
        const y = -Math.floor(frame / 4) * PET_SIZE;
        anchor.style.setProperty('--yarn-pose', `${x}px ${y}px`);
      }
      anchor.style.setProperty('--yarn-rise', (-rise / kittenScale) + 'px');
      anchor.style.setProperty('--yarn-mirror', String(frame === 7 ? 1 : jump.mirror));
    }

    // The chase RAF owns preparation, flight and recovery. Only the sprite rises.
    function advanceJump(now, dt, gap) {
      const lift = floorY - ballY;
      const reachable = grip && Math.abs(gap) <= reach + 1 &&
        lift >= 64 && maxRise >= 24 && lift <= pawReach + maxRise;

      if (!jump) {
        // A stationary target gets one attempt. Moving it meaningfully rearms play.
        if (lastLeap && (!grip || lift < 40 ||
            Math.hypot(ballX - lastLeap.x, ballY - lastLeap.y) >= 48)) lastLeap = null;
        if (!reachable || lastLeap || now < nextJumpAt) return false;
        if (walking) stopWalk(false);
        chaseVelocity = 0;
        clearGait();
        anchor.classList.remove('walking', 'facing-left');
        jump = { elapsed: 0, flight: 0, height: 0, mirror: gap < 0 ? -1 : 1, frame: -1 };
        anchor.classList.add('yarn-jump');
      } else {
        jump.elapsed += dt;
      }

      const airTime = jump.elapsed - .24;
      if (!jump.flight) {
        // Recheck at takeoff. A withdrawn or unreachable ball cancels the crouch.
        if (!reachable) {
          clearJump();
          nextJumpAt = now + 250;
          return false;
        }
        if (Math.abs(gap) > 3) jump.mirror = gap < 0 ? -1 : 1;
        if (airTime < 0) {
          drawJump(jump.elapsed < .1 ? 0 : 1);
          return true;
        }
        // Commit to a fixed trajectory even if the pointer moves or releases.
        jump.height = Math.min(maxRise, Math.max(lift * .45, lift - pawReach));
        jump.flight = 2 * Math.sqrt(2 * jump.height / 2200);
        lastLeap = { x: ballX, y: ballY };
      }

      const p = airTime / jump.flight;
      if (p < 1) {
        const rise = 4 * jump.height * p * (1 - p);
        const frame = p < .18 ? 2 : p < .42 ? 3 : p < .62 ? 4 : 5;
        drawJump(frame, rise);
        return true;
      }
      const grounded = airTime - jump.flight;
      if (grounded < .22) {
        drawJump(grounded < .13 ? 6 : 7);
        return true;
      }
      clearJump();
      nextJumpAt = now + 1100;
      return false;
    }

    // Row 2 reaches contact at 40% of the 400ms drawn swat.
    const swatContactMs = 160;
    function beginBat() {
      activePose = 'batting';
      anchor.classList.toggle('facing-left', ballX + ballSize / 2 < catX + PET_SIZE / 2);
      anchor.classList.add('batting');
    }

    // Feather poses use the same gesture atlas and facing rules as batting.
    // The chase RAF advances each committed reach once, even during pointer movement.
    function clearFeatherPose() {
      featherBeat = null;
      anchor.classList.remove('feather-pose');
      anchor.style.removeProperty('--feather-frame');
      if (activePose === 'batting') clearPose();
    }

    function featherFrame(frame) {
      anchor.style.setProperty('--feather-frame', `${-frame * PET_SIZE}px -384px`);
    }

    function startFeatherBeat(final, gap) {
      if (walking) stopWalk(false);
      chaseVelocity = 0;
      clearGait();
      clearYarnLook();
      clearFeatherPose();
      beginBat();
      anchor.classList.add('feather-pose');
      anchor.classList.toggle('facing-left', gap < 0);
      featherFrame(0);
      featherBeat = { elapsed: 0, final, pin: final && Math.random() < .5 };
      if (!final) lastReach = { x: ballX, y: ballY };
      if (final) ball.style.pointerEvents = 'none';
    }

    function advanceFeatherBeat(dt) {
      const beat = featherBeat;
      beat.elapsed += dt;
      const elapsed = beat.elapsed;
      const contact = beat.pin ? .24 : .16;
      const release = contact + (beat.pin ? .46 : beat.final ? .24 : .12);
      const end = release + (beat.final ? .32 : .16);
      // A quick tap recovers to standing. A longer catch holds the extended paw.
      featherFrame(elapsed < contact * .5 ? 0 : elapsed < contact ? 1 : elapsed < release ? 2 : 3);
      if (beat.final && elapsed >= contact) {
        ball.classList.add('feather-caught');
        if (elapsed >= release) ball.style.opacity = String(Math.max(0, 1 - (elapsed - release) / .3));
      }
      if (elapsed < end) return true;
      clearFeatherPose();
      if (beat.final) {
        cancelToy(false);
        return true;
      }
      return false;
    }

    function settleYarn() {
      if (!ownsYarn() || grip) return;
      beginBat();
      t(() => {
        if (!ownsYarn() || grip) return;
        clearPose();
        anchor.classList.remove('facing-left');
        ball.style.pointerEvents = 'none';
        ball.style.transition = 'opacity 450ms ease-out';
        ball.style.opacity = '0';
      }, 450);
      t(() => { if (ownsYarn() && !grip) cancelToy(false); }, 950);
    }

    function chaseYarn(now) {
      chaseFrame = null;
      if (!ownsYarn() || !chasingYarn) return;
      if (!canChaseYarn() || (grip && !ball.hasPointerCapture(grip.id))) {
        cancelToy(false);
        return;
      }

      // A delayed frame cannot turn into a large step across the screen.
      const dt = Math.max(0, Math.min(40, now - previousTime)) / 1000;
      previousTime = now;
      if (grip) toyUntil = Date.now() + 22000;
      if (!grip && ballY < floorY) {
        // Integrate gravity in screen pixels, independently of the kitten's jump.
        const gravity = feather ? 520 : 1800;
        const terminal = feather ? 235 : Infinity;
        ballY = Math.min(floorY, ballY + Math.min(terminal, fallSpeed + .5 * gravity * dt) * dt);
        fallSpeed = ballY === floorY ? 0 : Math.min(terminal, fallSpeed + gravity * dt);
        ball.style.top = ballY + 'px';
      }
      const gap = ballX + ballSize / 2 - (catX + PET_SIZE / 2);
      if (feather) {
        stalkLeft = Math.max(0, stalkLeft - dt);
        if (featherBeat && advanceFeatherBeat(dt)) {
          if (ownsYarn()) chaseFrame = requestAnimationFrame(chaseYarn);
          return;
        }
      }
      if (advanceJump(now, dt, gap)) {
        clearYarnLook();
        chaseFrame = requestAnimationFrame(chaseYarn);
        return;
      }
      if (grip && floorY - ballY >= 40 && Math.abs(gap) <= reach + 1) {
        anchor.classList.add('yarn-look-up');
        anchor.style.setProperty('--yarn-look-mirror', gap < 0 ? '-1' : '1');
      } else clearYarnLook();
      let target = clampToyX(catX + Math.sign(gap) * Math.max(0, Math.abs(gap) - reach), PET_SIZE);
      const lowFeather = feather && floorY - ballY <= 14;
      const waitingFeather = lowFeather && grip && now - stillSince >= 180 && stalkLeft === 0;
      if (feather && (!grip || waitingFeather)) {
        // Align the paw with the lure, including releases directly under the kitten.
        const centre = ballX + ballSize / 2 - PET_SIZE / 2;
        let side = catchSide || (gap < 0 ? -1 : 1);
        const near = clampToyX(centre - side * reach, PET_SIZE);
        const far = clampToyX(centre + side * reach, PET_SIZE);
        if (Math.abs(centre - near) + 1 < Math.abs(centre - far)) side *= -1;
        if (!grip) catchSide = side;
        target = clampToyX(centre - side * reach, PET_SIZE);
      }
      const remaining = target - catX;

      if (Math.abs(remaining) > .01) {
        const direction = Math.sign(remaining);
        if (!walking || chaseVelocity * direction < 0) chaseVelocity = 0;
        const brakingSpeed = Math.sqrt(2 * acceleration * Math.abs(remaining));
        const speed = feather && grip && stalkLeft > 0 && floorY - ballY < 40 ? 76 : chaseSpeed;
        chaseVelocity = direction * Math.min(speed, brakingSpeed, Math.abs(chaseVelocity) + acceleration * dt);
        const step = direction * Math.min(Math.abs(remaining), Math.abs(chaseVelocity) * dt);
        if (step !== 0) {
          walking = true;
          walkUntil = toyUntil;
          anchor.classList.add('walking');
          anchor.classList.toggle('facing-left', step < 0);
          catX += step;
          travelled += Math.abs(step);
          syncGait(travelled, .5, 1000, step < 0);
          rememberPixels(catX, ay);
          anchor.style.left = catX + 'px';
        }
      } else {
        if (walking) stopWalk(false);
        if (feather && Math.abs(gap) <= reach + 1 &&
            ((!grip && ballY === floorY) || (waitingFeather && !lastReach))) {
          startFeatherBeat(!grip, gap);
        } else if (!grip && !feather) {
          if (ballY === floorY) settleYarn();
          else chaseFrame = requestAnimationFrame(chaseYarn);
          return;
        }
      }
      chaseFrame = requestAnimationFrame(chaseYarn);
    }

    ball.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.isPrimary === false || grip || !ownsYarn() || !canChaseYarn()) return;
      try {
        ball.setPointerCapture(e.pointerId);
        if (!ball.hasPointerCapture(e.pointerId)) return;
      } catch { return; }
      e.preventDefault();
      e.stopPropagation();

      // Read the rendered roll before disabling its transition. ballX may
      // already contain the autonomous roll's destination several frames ahead.
      const rendered = getComputedStyle(ball);
      const liveX = parseFloat(rendered.left);
      const rotation = rendered.transform === 'none' ? '' : rendered.transform;
      if (Number.isFinite(liveX)) ballX = boundBallX(liveX);
      grip = {
        id: e.pointerId, offset: e.clientX - ballX,
        offsetY: Number.isFinite(e.clientY) ? e.clientY - ballY : ballSize / 2,
        startX: ballX, rotation
      };
      fallSpeed = 0;
      chaseVelocity = 0;
      if (!jump) lastLeap = null;
      if (feather) {
        clearFeatherPose();
        ball.classList.remove('feather-floating', 'feather-caught');
        stalkLeft = .65;
        stillSince = performance.now();
        stillX = ballX;
        stillY = ballY;
        lastReach = null;
        catchSide = 0;
      }

      // Take over this same ball. Keep its registered cleanup for every
      // existing interruption path, but retire the autonomous sequence.
      timers.splice(0).forEach(clearTimeout);
      clearTimeout(clickTimer);
      stopWalk(false);
      clearPose();
      clearGait();
      anchor.classList.remove('walking', 'facing-left');
      catX = parseFloat(anchor.style.left);
      chasingYarn = true;
      resetRoutine(true);
      ball.classList.add('yarn-controlled', 'yarn-held');
      ball.style.transition = 'none';
      ball.style.opacity = '1';
      ball.style.left = ballX + 'px';
      ball.style.top = ballY + 'px';
      ball.style.transform = rotation || 'none';
      toyUntil = walkUntil = Date.now() + 22000;
      previousTime = performance.now();
      if (chaseFrame === null) chaseFrame = requestAnimationFrame(chaseYarn);
    });

    ball.addEventListener('pointermove', e => {
      if (!grip || e.pointerId !== grip.id || !ownsYarn()) return;
      e.preventDefault();
      e.stopPropagation();
      if (!canChaseYarn()) { cancelToy(false); return; }
      moveBall(e);
    });

    ball.addEventListener('pointerup', e => {
      if (!grip || e.pointerId !== grip.id || !ownsYarn()) return;
      e.preventDefault();
      e.stopPropagation();
      if (!canChaseYarn()) { cancelToy(false); return; }
      moveBall(e);
      releaseBallCapture();
      // Allow enough time to physically reach a distant release point.
      if (feather) {
        stalkLeft = 0;
        catchSide = 0;
        if (ballY < floorY) ball.classList.add('feather-floating');
      }
      const distance = Math.abs(ballX + ballSize / 2 - catX - PET_SIZE / 2);
      const floatTime = feather ? Math.ceil((floorY - ballY) / 235 * 1000) : 0;
      const timeout = 4000 + Math.ceil(distance / chaseSpeed * 1000) + floatTime;
      toyUntil = walkUntil = Date.now() + timeout;
      t(() => { if (ownsYarn() && !grip) cancelToy(false); }, timeout);
    });

    function cancelBallPointer(e) {
      if (!grip || e.pointerId !== grip.id || !ownsYarn()) return;
      e.stopPropagation();
      cancelToy(false);
    }
    ball.addEventListener('pointercancel', cancelBallPointer);
    ball.addEventListener('lostpointercapture', cancelBallPointer);
    ball.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); });
    ball.addEventListener('dblclick', e => { e.preventDefault(); e.stopPropagation(); });

    if (feather) {
      // A manual wand waits for its first grab. No autonomous roll or pursuit.
      activePose = ballX + ballSize / 2 < catX + PET_SIZE / 2 ? 'look-left' : 'look';
      anchor.classList.add(activePose);
      t(() => {
        if (!ownsYarn() || grip) return;
        clearPose();
        beginBat();
        anchor.classList.add('feather-pose');
        featherFrame(0);
      }, 480);
      t(() => { if (ownsYarn() && !grip) cancelToy(false); }, 18000);
      return;
    }

    // ── Helper: smoothly walk cat toward a target X over `dur` ms ──
    // In the test harness there is no RAF advancement during setTimeout chains,
    // so we teleport immediately and call onDone so the sequence keeps running.
    function walkCatTo(targetX, dur, onDone) {
      if (!ownsYarn() || chasingYarn) return;
      const startX = parseFloat(anchor.style.left);
      const clampedTarget = Math.max(0, Math.min(maxX, targetX));
      const dir = clampedTarget >= startX ? 1 : -1;
      const actualDist = Math.abs(clampedTarget - startX);
      if (actualDist < 4) { onDone && onDone(); return; }

      if (globalThis.harness) {
        // Harness: teleport instantly so walking never stalls the sequence
        catX = clampedTarget;
        rememberPixels(catX, parseFloat(anchor.style.top));
        anchor.style.left = catX + 'px';
        onDone && onDone();
        return;
      }

      walking = true;
      walkUntil = Date.now() + Math.max(dur, 1200) + 1000;
      anchor.classList.add('walking');
      anchor.classList.toggle('facing-left', dir < 0);
      const generation = ++walkGeneration;
      const started = performance.now();
      syncGait(0, 0, dur || 1200, dir < 0);

      function frame(now) {
        if (!ownsYarn() || chasingYarn || generation !== walkGeneration) return;
        const p = Math.min(1, Math.max(0, (now - started) / (dur || 1200)));
        const eased = rampProgress(p);
        catX = startX + (clampedTarget - startX) * eased;
        syncGait(actualDist * eased, p, dur || 1200, dir < 0);
        rememberPixels(catX, parseFloat(anchor.style.top));
        anchor.style.left = catX + 'px';
        if (p < 1) { walkFrame = requestAnimationFrame(frame); }
        else { walkFrame = null; walking = false; clearGait(); anchor.classList.remove('walking'); walkGeneration++; onDone && onDone(); }
      }
      walkFrame = requestAnimationFrame(frame);
    }

    // ── Helper: smoothly roll ball from current position by `dx` px ──
    let ballAngle = 0;
    function rollBall(dx, dur) {
      if (!ball.isConnected) return;
      const dest = Math.max(16, Math.min(innerWidth - 38, ballX + dx));
      const dist = dest - ballX;
      ballAngle += Math.round((dist / 22) * 180);
      ball.style.transition = `left ${dur}ms cubic-bezier(0.25,0.8,0.5,1), transform ${dur}ms cubic-bezier(0.25,0.8,0.5,1)`;
      ball.style.left = dest + 'px';
      ball.style.transform = `rotate(${ballAngle}deg)`;
      ballX = dest;
    }

    // ── Chase sequence ──
    // Phase 0 → 500ms: cat spots the ball (look toward it)
    const lookCls = ballX < catX + 96 ? 'look-left' : 'look';
    activePose = lookCls;
    anchor.classList.add(lookCls);

    t(() => {
      if (!toyCleanup) return;
      clearPose();

      // Phase 1: cat trots toward ball (stop ~24px short so it appears to reach)
      const targetCatX = ballX - 96 - 24 * (ballX > catX + 96 ? 1 : -1);
      const dist1 = Math.abs(targetCatX - catX);
      const dur1 = Math.round((dist1 / 65) * 900);

      walkCatTo(targetCatX, dur1, () => {
        if (!toyCleanup) return;

        // Phase 2: first bat / pounce
        beginBat();
        const rollDir1 = ballX >= catX + 96 ? 1 : -1;
        const roll1 = 110 + Math.random() * 70;
        t(() => rollBall(rollDir1 * roll1, 500), swatContactMs);

        t(() => {
          if (!toyCleanup) return;
          clearPose();

          // Brief pause: cat watches ball roll
          activePose = 'look'; anchor.classList.add('look');

          t(() => {
            if (!toyCleanup) return;
            clearPose();

            // Phase 3: cat chases ball again
            const targetCatX2 = ballX - 96 - 20 * (ballX > catX + 96 ? 1 : -1);
            const dist2 = Math.abs(targetCatX2 - parseFloat(anchor.style.left));
            const dur2 = Math.round((dist2 / 65) * 800);

            walkCatTo(targetCatX2, dur2, () => {
              if (!toyCleanup) return;

              // Phase 4: second bat
              beginBat();
              const rollDir2 = Math.random() < 0.4 ? -(ballX >= catX + 96 ? 1 : -1) : (ballX >= catX + 96 ? 1 : -1);
              const roll2 = 90 + Math.random() * 60;
              t(() => rollBall(rollDir2 * roll2, 450), swatContactMs);

              t(() => {
                if (!toyCleanup) return;
                clearPose();

                // Phase 5: 55% chance of a third chase round
                const doThirdChase = Math.random() < 0.55;
                const finalDelay = doThirdChase ? 2400 : 800;

                if (doThirdChase) {
                  activePose = 'look'; anchor.classList.add('look');
                  t(() => {
                    if (!toyCleanup) return;
                    clearPose();
                    const targetCatX3 = ballX - 96 - 18 * (ballX > parseFloat(anchor.style.left) + 96 ? 1 : -1);
                    const dist3 = Math.abs(targetCatX3 - parseFloat(anchor.style.left));
                    const dur3 = Math.round((dist3 / 65) * 750);
                    walkCatTo(targetCatX3, dur3, () => {
                      if (!toyCleanup) return;
                      beginBat();
                      const rollDir3 = Math.random() < 0.5 ? -1 : 1;
                      t(() => rollBall(rollDir3 * (60 + Math.random() * 40), 400), swatContactMs);
                      t(() => { if (toyCleanup) clearPose(); }, 600);
                    });
                  }, 500);
                }

                // Phase 6: ball wobbles to a stop, fades, cleanup
                t(() => {
                  if (!ball.isConnected) return;
                  ball.style.pointerEvents = 'none';
                  ball.style.transition = 'opacity 0.9s ease-out';
                  ball.style.opacity = '0';
                }, finalDelay);

                t(() => {
                  done = true; toyCleanup = null;
                  clearPose();
                  if (walking) stopWalk(false);
                  if (ball.isConnected) ball.remove();
                }, finalDelay + 1000);

              }, 450 + Math.random() * 150);
            });
          }, 400 + Math.random() * 200);
        }, 500 + Math.random() * 100);
      });
    }, 550 + Math.random() * 150);
  }

  // Direction belongs to the pose so clearPose also removes its mirror.
  function reachForToy(centerX) {
    clearPose();
    activePose = centerX < PET_SIZE / 2 ? 'reach-left' : 'reach-right';
    anchor.classList.add(activePose);
  }

  function playButterfly() {
    if (!canIdle() || motion.matches) return;
    const ay = parseFloat(anchor.style.top);
    // Start near kitten head, safely within viewport
    const startRelX = 60 + Math.random() * 72;
    const startRelY = ay < 50 ? (20 + Math.random() * 20) : -(20 + Math.random() * 20);
    const bf = document.createElement('div');
    bf.className = 'toy-butterfly';
    bf.setAttribute('aria-hidden', 'true');
    bf.style.cssText = `left:${startRelX}px;top:${startRelY}px`;
    anchor.append(bf);

    let done = false;
    const timers = [];
    function t(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }

    // Kitten head-tilt look
    const lookCls = startRelX + 14 < PET_SIZE / 2 ? 'look-left' : 'look';
    activePose = lookCls; anchor.classList.add(lookCls);

    // Butterfly flutters in a wandering path using CSS animation key driven by JS
    let phase = 0;
    const phases = [
      { dx: (Math.random() - 0.5) * 60, dy: -15 - Math.random() * 20 },
      { dx: (Math.random() - 0.5) * 60, dy: -10 - Math.random() * 15 },
      { dx: (Math.random() - 0.5) * 40, dy: 5 + Math.random() * 10 },
    ];
    let curX = startRelX, curY = startRelY;

    function flutter() {
      if (!toyCleanup || phase >= phases.length) return;
      const { dx, dy } = phases[phase++];
      curX = Math.max(-20, Math.min(210, curX + dx));
      curY = Math.max(-60, Math.min(60, curY + dy));
      bf.style.left = curX + 'px'; bf.style.top = curY + 'px';
      bf.style.transition = `left ${0.7 + Math.random() * 0.4}s ease-in-out, top ${0.6 + Math.random() * 0.3}s ease-in-out`;
    }
    flutter();
    t(flutter, 800 + Math.random() * 200);
    t(flutter, 1600 + Math.random() * 300);

    // Follow the butterfly's rendered center, including a crossing mid-flutter.
    function butterflyCenter() {
      const x = globalThis.harness ? curX : parseFloat(getComputedStyle(bf).left);
      return (Number.isFinite(x) ? x : curX) + 14;
    }
    bf.addEventListener('transitionend', e => {
      if (done || e.propertyName !== 'left' || !toyCleanup ||
          (activePose !== 'reach-left' && activePose !== 'reach-right')) return;
      const next = butterflyCenter() < PET_SIZE / 2 ? 'reach-left' : 'reach-right';
      if (next !== activePose) {
        anchor.classList.remove(activePose);
        activePose = next;
        anchor.classList.add(activePose);
      }
    });
    const reachTime = 1200 + Math.random() * 400;
    t(() => {
      if (!toyCleanup) return;
      reachForToy(butterflyCenter());
    }, reachTime);

    // Butterfly flies away and fades
    t(() => {
      if (!toyCleanup) return;
      clearPose();
      const lookAway = butterflyCenter() < PET_SIZE / 2 ? 'look-left' : 'look';
      activePose = lookAway; anchor.classList.add(lookAway);
      const flyX = curX + (Math.random() < 0.5 ? -80 : 80);
      const flyY = curY - 60;
      bf.style.left = flyX + 'px'; bf.style.top = flyY + 'px';
      bf.style.opacity = '0';
      bf.style.transition = `left 1s ease-in, top 0.8s ease-in, opacity 0.9s ease-in`;
    }, 2600 + Math.random() * 400);

    t(() => {
      done = true; toyCleanup = null;
      clearPose();
      if (bf.isConnected) bf.remove();
    }, 3800 + Math.random() * 400);

    trackToy(() => {
      if (done) return; done = true;
      timers.forEach(clearTimeout); clearPose();
      if (bf.isConnected) bf.remove();
    });
  }

  function playHeart() {
    if (!canIdle() || motion.matches) return;
    const ay = parseFloat(anchor.style.top);
    // Heart appears above kitten, safely within viewport
    const relX = 40 + Math.random() * 60;
    const relY = ay < 60 ? (20 + Math.random() * 20) : -(25 + Math.random() * 20);

    const heart = document.createElement('div');
    heart.className = 'toy-heart';
    heart.setAttribute('aria-hidden', 'true');
    heart.style.cssText = `left:${relX}px;top:${relY}px`;
    anchor.append(heart);

    let done = false;
    const timers = [];
    function t(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }

    // Kitten looks toward the heart, then lifts a paw before the burst.
    activePose = relX + 10 < PET_SIZE / 2 ? 'look-left' : 'look';
    anchor.classList.add(activePose);

    t(() => {
      if (!toyCleanup) return;
      reachForToy(relX + 10);
    }, 900 + Math.random() * 200);

    // Heart bursts into sparkles
    t(() => {
      if (!toyCleanup) return;
      heart.classList.add('toy-heart-burst');
      // Create sparkle particles
      for (let i = 0; i < 4; i++) {
        const sp = document.createElement('span');
        sp.className = 'toy-sparkle';
        sp.textContent = ['✦', '✧', '♡', '·'][i];
        sp.style.cssText = `--sx:${(Math.random() - 0.5) * 40}px;--sy:${-(20 + Math.random() * 30)}px;animation-delay:${i * 0.08}s`;
        heart.append(sp);
      }
    }, 1500 + Math.random() * 200);

    // Clear reaction, fade out
    t(() => {
      if (!toyCleanup) return;
      clearPose();
      heart.style.opacity = '0';
      heart.style.transition = 'opacity 0.6s ease-out';
    }, 2500);

    t(() => {
      done = true; toyCleanup = null;
      clearPose();
      if (heart.isConnected) heart.remove();
    }, 3300);

    trackToy(() => {
      if (done) return; done = true;
      timers.forEach(clearTimeout); clearPose();
      if (heart.isConnected) heart.remove();
    });
  }

  // The hideout is a foreground visit. Only manual dragging writes a home.
  function boxTarget() {
    const { ax, ay } = toyPosition();
    const maxX = innerWidth - PET_SIZE, maxY = innerHeight - PET_SIZE;
    if (!Number.isFinite(ax) || !Number.isFinite(ay) || ax < 0 || ax > maxX || ay < 0 || ay > maxY) return null;
    const left = ax, right = maxX - ax;
    const direction = right >= left ? 1 : -1;
    const room = Math.max(left, right);
    if (room < 164) return null;
    const target = clampToyX(ax + direction * Math.min(room, 220), PET_SIZE);
    return { ax, ay, target, direction };
  }
  function playBox() {
    const placement = boxTarget();
    if (!placement || !canIdle() || boxSession || stroke) return false;
    const { ax, ay, target, direction } = placement;
    const rim = target - direction * 32;
    const beside = target - direction * 164;
    const approach = Math.abs(rim - ax);
    const approachMs = approach / 86 * 1000;
    const exitMs = Math.abs(beside - rim) / 100 * 1000;
    // Atlas indices are row-major. Frame zero belongs exclusively to the prop.
    const poses = [
      [1, 600], [2, 750], [3, between([1400, 1900])],
      [5, 950], [6, between([1000, 1450])], [3, 850],
      [4, between([3300, 4200])], [5, 1150], [7, 800], [1, 400]
    ];
    const prop = el('div', 'box-prop');
    prop.setAttribute('aria-hidden', 'true');
    prop.append(el('span', 'box-empty'));
    const session = { started: false };
    boxSession = session;
    let raf = null, deadline = null, phase = 'waiting', started = 0, poseIndex = 0;
    let decoded = false, lastX = ax;
    const image = new Image();
    const owns = () => boxSession === session && toyCleanup === cleanup;
    function cleanup() {
      if (boxSession !== session) return;
      boxSession = null;
      cancelAnimationFrame(raf);
      clearTimeout(deadline);
      removeEventListener('focus', begin);
      image.removeAttribute('src');
      prop.remove();
      if (session.started) {
        clearGait();
        anchor.classList.remove('walking', 'facing-left', 'box-inside');
        for (const key of ['--box-x', '--box-y', '--box-mirror']) anchor.style.removeProperty(key);
      }
    }
    function blocked() {
      return isResting() || document.hidden || state.hidden || state.sleeping || motion.matches ||
        Boolean(document.fullscreenElement) || typing() || !panel.hidden || !bubble.hidden ||
        dragging || stroke || walking || activePose || reactionKind || peekaboo || currentGift ||
        performance.now() < menuPendingUntil;
    }
    function moveTo(x) {
      lastX = x;
      rememberPixels(x, ay);
      position();
      // The unzoomed wrapper moves in page pixels, independently of the .85 art.
      prop.style.transform = 'translateX(' + (target - parseFloat(anchor.style.left)) + 'px)';
    }
    function gait(from, to, progress, duration) {
      const eased = rampProgress(progress);
      anchor.classList.add('walking');
      anchor.classList.toggle('facing-left', to < from);
      syncGait(Math.abs(to - from) * eased, progress, duration, to < from);
      moveTo(from + (to - from) * eased);
    }
    function finishGait() {
      clearGait();
      anchor.classList.remove('walking', 'facing-left');
    }
    function showPose(index) {
      anchor.style.setProperty('--box-x', (-PET_SIZE * (index % 4)) + 'px');
      anchor.style.setProperty('--box-y', (-PET_SIZE * Math.floor(index / 4)) + 'px');
    }
    function frame(now) {
      if (!owns()) return;
      if (blocked() || !document.hasFocus()) { cancelToy(false); return; }
      const elapsed = Math.max(0, now - started);
      if (phase === 'approach') {
        const progress = Math.min(1, elapsed / approachMs);
        gait(ax, rim, progress, approachMs);
        if (progress === 1) {
          finishGait();
          // The drawn kitten is 32 CSS pixels toward the approach side.
          // Swap both layers and the anchor in the same paint.
          showPose(poses[0][0]);
          anchor.classList.add('box-inside');
          prop.hidden = true;
          moveTo(target);
          phase = 'inside'; started = now;
        }
      } else if (phase === 'inside') {
        if (elapsed >= poses[poseIndex][1]) {
          poseIndex++;
          started = now;
          if (poseIndex < poses.length) showPose(poses[poseIndex][0]);
          else {
            anchor.classList.remove('box-inside');
            moveTo(rim);
            prop.hidden = false;
            phase = 'exit';
            gait(rim, beside, 0, exitMs);
          }
        }
      } else if (phase === 'exit') {
        const progress = Math.min(1, elapsed / exitMs);
        gait(rim, beside, progress, exitMs);
        if (progress === 1) {
          finishGait();
          phase = 'settle'; started = now;
        }
      } else if (elapsed >= 850) {
        cancelToy(false);
        resetRoutine(true);
        schedule();
        return;
      }
      raf = requestAnimationFrame(frame);
    }
    function begin() {
      if (!owns() || session.started || !decoded || !document.hasFocus()) return;
      if (blocked()) { cancelToy(false); return; }
      removeEventListener('focus', begin);
      clearTimeout(deadline);
      session.started = true;
      anchor.style.setProperty('--box-mirror', String(direction));
      anchor.prepend(prop);
      moveTo(lastX);
      phase = 'approach'; started = performance.now();
      toyUntil = Date.now() + 18000;
      deadline = setTimeout(() => { if (owns()) cancelToy(false); }, 18000);
      raf = requestAnimationFrame(frame);
    }
    trackToy(cleanup);
    // A browser-action popup can temporarily own focus. Never force it back.
    addEventListener('focus', begin);
    deadline = setTimeout(() => { if (owns()) cancelToy(false); }, 4000);
    image.src = chrome.runtime.getURL('pet-box-hd.png');
    image.decode().then(() => {
      if (!owns()) return;
      decoded = true;
      begin();
    }).catch(() => { if (owns()) cancelToy(false); });
    return true;
  }
  function tryStartToy(preferredKind) {
    if (!canIdle() || motion.matches) return;
    if (preferredKind === 'box') return playBox();
    // The wand is available only by explicit request.
    if (preferredKind === 'feather') {
      playYarn('feather');
      return;
    }
    // Pick a toy; yarn is the lively chase toy so weight it heavily
    const toys = ['yarn', 'butterfly', 'heart'];
    let kind = preferredKind;
    if (!kind || !toys.includes(kind)) {
      const pool = ['yarn', 'yarn', 'butterfly', 'heart'];
      const available = lastToyKind ? pool.filter(t => t !== lastToyKind) : pool;
      kind = available[Math.floor(Math.random() * available.length)];
    }
    lastToyKind = kind;
    if (kind === 'yarn') playYarn();
    else if (kind === 'butterfly') playButterfly();
    else playHeart();
  }
  globalThis.__lovebugToy = tryStartToy;
  globalThis.__lovebugYarn = playYarn;

  // ── Feature 3: Peekaboo Mode ──────────────────────────────────────────
  let peekaboo = null;
  let lastPeekabooTime = globalThis.harness ? Date.now() : 0;
  let peekabooCooldown = globalThis.harness ? (480000 + Math.random() * 420000) : (45000 + Math.random() * 45000);

  function getPeekabooTarget() {
    if (!anchor) return null;
    const currentX = parseFloat(anchor.style.left);
    const currentY = parseFloat(anchor.style.top);
    if (!Number.isFinite(currentX) || !Number.isFinite(currentY)) return null;

    // Visible slice width when hidden behind edge (~75px out of 192px sprite = ~61% hidden)
    const VISIBLE_SLICE = 75;
    const leftEdgeX = -(PET_SIZE - VISIBLE_SLICE); // -117px
    const rightEdgeX = innerWidth - VISIBLE_SLICE;  // innerWidth - 75px

    const distToLeft = Math.abs(currentX - leftEdgeX);
    const distToRight = Math.abs(rightEdgeX - currentX);

    // Pick the nearer horizontal edge
    const edge = distToLeft <= distToRight ? 'left' : 'right';
    const targetX = edge === 'left' ? leftEdgeX : rightEdgeX;
    const distance = edge === 'left' ? distToLeft : distToRight;

    // Skip peekaboo if too far from the nearest edge (avoids long cross-screen trek)
    const maxDistance = globalThis.harness ? Math.min(380, innerWidth * 0.45) : Math.min(550, innerWidth * 0.55);
    if (distance > maxDistance || distance < 25) return null;

    return { edge, targetX, currentX, currentY, distance };
  }

  function shouldPeekaboo() {
    if (globalThis.harness && !globalThis.harness.allowPeekaboo) return false;
    if (Date.now() - lastPeekabooTime < peekabooCooldown) return false;
    if (Date.now() - lastGiftTime < (globalThis.harness ? 60000 : 15000)) return false;
    return getPeekabooTarget() !== null;
  }

  function cancelPeekaboo(persist = true) {
    if (!peekaboo) return false;
    const current = peekaboo;
    peekaboo = null;

    current.timers.forEach(clearTimeout);

    walkGeneration++;
    if (walkFrame) {
      cancelAnimationFrame(walkFrame);
      walkFrame = null;
    }
    walking = false;
    clearGait();

    anchor.classList.remove(
      'walking', 'facing-left',
      'peeking', 'peekaboo-left', 'peekaboo-right',
      'peeking-tilt', 'peeking-scoot'
    );

    if (persist) {
      rememberPixels(parseFloat(anchor.style.left), parseFloat(anchor.style.top));
      position();
      if (globalThis.harness) void store({ position: { ...state.position } });
    }
    return true;
  }

  function tryStartPeekaboo() {
    if (!canIdle() || motion.matches || peekaboo) return;
    const target = getPeekabooTarget();
    if (!target) return;

    lastPeekabooTime = Date.now();
    peekabooCooldown = 480000 + Math.random() * 420000;

    const originPos = { ...state.position };
    const originX = target.currentX;
    const originY = target.currentY;
    const targetX = target.targetX;
    const edge = target.edge;

    peekaboo = {
      originPos,
      originX,
      originY,
      targetX,
      edge,
      phase: 'out',
      until: Date.now() + 10500,
      timers: []
    };

    function pt(fn, ms) {
      const id = setTimeout(() => {
        if (!peekaboo) return;
        fn();
      }, ms);
      peekaboo.timers.push(id);
      return id;
    }

    // Step 1: Walk to the edge
    walking = true;
    anchor.classList.add('walking');
    // Facing left when moving to left edge; facing right (facing-left = false) when moving to right edge
    const walkDir = edge === 'left' ? -1 : 1;
    anchor.classList.toggle('facing-left', walkDir < 0);

    const generation = ++walkGeneration;
    const durationOut = Math.max(1100, Math.min(2400, (target.distance / 115) * 1000));
    const startedOut = performance.now();
    syncGait(0, 0, durationOut, walkDir < 0);

    function frameOut(now) {
      if (generation !== walkGeneration || !walking || !peekaboo || peekaboo.phase !== 'out') return;
      if (isResting() || state.sleeping || motion.matches || !panel.hidden || dragging || activePose || reactionKind || toyCleanup || typing()) {
        cancelPeekaboo(true);
        return;
      }
      const p = Math.min(1, (now - startedOut) / durationOut);
      const eased = globalThis.harness ? p : rampProgress(Math.max(0,p));
      const curX = originX + (targetX - originX) * eased;
      syncGait(target.distance * eased, p, durationOut, walkDir < 0);
      anchor.style.left = `${curX}px`;

      if (p < 1) {
        walkFrame = requestAnimationFrame(frameOut);
      } else {
        // Arrived at edge! Stop walk, begin Peeking phase
        walkFrame = null;
        walking = false;
        clearGait();
        anchor.classList.remove('walking');
        peekaboo.phase = 'peeking';

        // Turn to look into the webpage:
        // At left edge: looks toward right (into page) -> facing-left is false
        // At right edge: looks toward left (into page) -> facing-left is true
        anchor.classList.toggle('facing-left', edge === 'right');
        anchor.classList.add('peeking', edge === 'left' ? 'peekaboo-left' : 'peekaboo-right');

        // Playful peek animations
        // 1) Subtle curious head tilt
        pt(() => {
          if (!peekaboo || peekaboo.phase !== 'peeking') return;
          anchor.classList.add('peeking-tilt');
        }, 550 + Math.random() * 250);

        // 2) Slow curious blink
        pt(() => {
          if (!peekaboo || peekaboo.phase !== 'peeking') return;
          pose('blink', 650);
        }, 1300 + Math.random() * 300);

        // 3) Occasional tiny peek scoot further into view, then settle back
        pt(() => {
          if (!peekaboo || peekaboo.phase !== 'peeking') return;
          anchor.classList.remove('peeking-tilt');
          anchor.classList.add('peeking-scoot');
          pt(() => {
            if (!peekaboo || peekaboo.phase !== 'peeking') return;
            anchor.classList.remove('peeking-scoot');
          }, 650);
        }, 2200 + Math.random() * 300);

        // 4) Return walk after peek duration (approx 3.2 - 4.2 seconds)
        const totalPeekDuration = 3200 + Math.random() * 1000;
        pt(() => {
          if (!peekaboo || peekaboo.phase !== 'peeking') return;
          startReturnWalk();
        }, totalPeekDuration);
      }
    }

    walkFrame = requestAnimationFrame(frameOut);

    function startReturnWalk() {
      if (!peekaboo) return;
      peekaboo.phase = 'return';
      anchor.classList.remove(
        'peeking', 'peekaboo-left', 'peekaboo-right',
        'peeking-tilt', 'peeking-scoot'
      );

      // Walk back toward original position:
      // From left edge: walking right -> facing-left = false
      // From right edge: walking left -> facing-left = true
      walking = true;
      anchor.classList.add('walking');
      anchor.classList.toggle('facing-left', edge === 'right');

      const returnGen = ++walkGeneration;
      const durationReturn = Math.max(1100, Math.min(2400, (target.distance / 115) * 1000));
      const startedReturn = performance.now();
      const fromX = parseFloat(anchor.style.left);
      syncGait(0, 0, durationReturn, edge === 'right');

      function frameReturn(now) {
        if (returnGen !== walkGeneration || !walking || !peekaboo || peekaboo.phase !== 'return') return;
        if (isResting() || state.sleeping || motion.matches || !panel.hidden || dragging || activePose || reactionKind || toyCleanup || typing()) {
          cancelPeekaboo(true);
          return;
        }
        const p = Math.min(1, (now - startedReturn) / durationReturn);
        const eased = globalThis.harness ? p : rampProgress(Math.max(0,p));
        const curX = fromX + (originX - fromX) * eased;
        syncGait(Math.abs(originX - fromX) * eased, p, durationReturn, edge === 'right');
        anchor.style.left = `${curX}px`;

        if (p < 1) {
          walkFrame = requestAnimationFrame(frameReturn);
        } else {
          // Arrived back home!
          walkFrame = null;
          walking = false;
          clearGait();
          anchor.classList.remove('walking', 'facing-left');
          const savedPos = peekaboo.originPos;
          peekaboo = null;
          state.position = savedPos;
          position();
        }
      }

      walkFrame = requestAnimationFrame(frameReturn);
    }
  }
  globalThis.__lovebugPeekaboo = tryStartPeekaboo;

  // ── Feature 6: Surprise Gifts 🎁 ──────────────────────────────────────
  let currentGift = null;
  const GIFT_KINDS = ['flower', 'heart', 'star', 'present'];

  function getGiftInterval(frequency) {
    if (globalThis.harness) {
      if (frequency === 'frequent') return (15 + Math.random() * 10) * 60 * 1000;
      if (frequency === 'rare') return (35 + Math.random() * 10) * 60 * 1000;
      return (25 + Math.random() * 10) * 60 * 1000; // 'normal' default (25-35 min)
    }
    if (frequency === 'frequent') return (2 + Math.random() * 2) * 60 * 1000; // 2-4 min
    if (frequency === 'rare') return (8 + Math.random() * 8) * 60 * 1000;   // 8-16 min
    return (3 + Math.random() * 3) * 60 * 1000; // 3-6 min
  }
  let giftCooldown = getGiftInterval(defaults.giftFrequency);
  let lastGiftTime = Date.now();
  let lastGiftKind = null;

  function shouldGift() {
    if (state.surpriseGifts === false) return false;
    if (globalThis.harness && !globalThis.harness.allowGift) return false;
    if (Date.now() - lastGiftTime < giftCooldown) return false;
    if (Date.now() - lastPeekabooTime < (globalThis.harness ? 60000 : 15000)) return false;
    return canGift();
  }

  function pickGiftMessage(kind) {
    const pools = globalThis.LOVEBUG_GIFT_MESSAGES;
    if (!pools || typeof pools !== 'object') return null;
    const pool = Array.isArray(pools[kind]) ? pools[kind] : [];
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function cancelGift() {
    if (!currentGift) return false;
    const g = currentGift;
    currentGift = null;
    g.timers.forEach(clearTimeout);
    clearPose();
    if (g.element && g.element.isConnected) {
      g.element.remove();
    }
    if (g.particles) {
      g.particles.forEach(p => { if (p.isConnected) p.remove(); });
    }
    anchor.classList.remove('gift-active', 'gift-flower', 'gift-heart', 'gift-star', 'gift-present');
    if (g.bubbleShown) {
      clearTimeout(bubbleTimer);
      bubble.hidden = true;
    }
    return true;
  }

  function buildFlowerElement() {
    const wrap = el('div', 'surprise-gift gift-flower');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `
      <path d="M12 14 C12 18 10 21 8 22 M11 17 C13 16 15 14 15 14" stroke="#93c5a7" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <g fill="#fbcfe8" stroke="#f472b6" stroke-width="0.8">
        <circle cx="12" cy="7" r="3.5"/>
        <circle cx="7.5" cy="10.5" r="3.5"/>
        <circle cx="9.2" cy="15.5" r="3.5"/>
        <circle cx="14.8" cy="15.5" r="3.5"/>
        <circle cx="16.5" cy="10.5" r="3.5"/>
      </g>
      <circle cx="12" cy="11.8" r="3" fill="#fef08a" stroke="#fde047" stroke-width="0.8"/>
    `;
    wrap.append(svg);
    return wrap;
  }

  function buildHeartElement() {
    const wrap = el('div', 'surprise-gift gift-heart');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `
      <defs>
        <linearGradient id="lb-heart-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffb3d1"/>
          <stop offset="100%" stop-color="#f472b6"/>
        </linearGradient>
      </defs>
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="url(#lb-heart-grad)" stroke="#f472b6" stroke-width="1"/>
      <path d="M6 7 Q8 5 10 6" stroke="rgba(255,255,255,0.75)" stroke-width="1.2" stroke-linecap="round" fill="none"/>
    `;
    wrap.append(svg);
    return wrap;
  }

  function buildStarElement() {
    const wrap = el('div', 'surprise-gift gift-star');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `
      <defs>
        <linearGradient id="lb-star-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="100%" stop-color="#facc15"/>
        </linearGradient>
      </defs>
      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" fill="url(#lb-star-grad)" stroke="#eab308" stroke-width="1" stroke-linejoin="round"/>
      <circle cx="9" cy="8" r="1.1" fill="#ffffff" opacity="0.85"/>
    `;
    wrap.append(svg);
    return wrap;
  }

  function buildPresentElement() {
    const wrap = el('div', 'surprise-gift gift-present');
    const box = el('div', 'gift-box');
    const lid = el('div', 'gift-box-lid');
    const bow = el('div', 'gift-bow');
    lid.append(bow);
    const base = el('div', 'gift-box-base');
    const surprise = el('div', 'gift-surprise-item');
    surprise.setAttribute('aria-hidden', 'true');
    box.append(lid, base, surprise);
    wrap.append(box);
    return wrap;
  }

  function tryStartGift(forcedKind) {
    if (state.surpriseGifts === false && !forcedKind) return;
    if (forcedKind) {
      stopWalk(); clearPose(); cancelToy(); cancelPeekaboo(true); cancelGift();
    }
    if (!canGift()) return;

    // Pick kind avoiding immediate repeat
    const available = lastGiftKind ? GIFT_KINDS.filter(k => k !== lastGiftKind) : GIFT_KINDS;
    const kind = forcedKind || available[Math.floor(Math.random() * available.length)];
    lastGiftKind = kind;
    lastGiftTime = Date.now();
    giftCooldown = getGiftInterval(state.giftFrequency);

    const timers = [];
    function gt(fn, ms) {
      const id = setTimeout(() => {
        if (!currentGift) return;
        fn();
      }, ms);
      timers.push(id);
      return id;
    }

    const giftRecord = {
      kind,
      until: Date.now() + 22000,
      timers,
      element: null,
      particles: [],
      bubbleShown: false,
      interacted: false
    };
    currentGift = giftRecord;

    // Look down / toward paws
    activePose = 'look';
    anchor.classList.add('look', 'gift-active', 'gift-' + kind);

    // Build gift element
    let giftEl;
    if (kind === 'flower') giftEl = buildFlowerElement();
    else if (kind === 'heart') giftEl = buildHeartElement();
    else if (kind === 'star') giftEl = buildStarElement();
    else giftEl = buildPresentElement();

    giftEl.setAttribute('role', 'button');
    giftEl.setAttribute('tabindex', '0');
    const labels = {
      flower: `A tiny flower from ${state.name}. Click to accept 🌸`,
      heart: `A tiny heart from ${state.name}. Click to accept 💗`,
      star: `A shining star from ${state.name}. Click to accept ⭐`,
      present: `A wrapped gift from ${state.name}. Click to open 🎁`
    };
    giftEl.setAttribute('aria-label', labels[kind] || 'Gift from Lovebug');

    // Appearance
    gt(() => {
      if (!currentGift) return;
      anchor.append(giftEl);
      giftRecord.element = giftEl;
    }, motion.matches ? 0 : 350);

    // Presenting movement & particles
    gt(() => {
      if (!currentGift) return;
      clearPose();
      if (!motion.matches) {
        giftEl.classList.add('gift-presented');
        if (kind === 'present') giftEl.classList.add('gift-wiggle');
        pose('twitch', 600);
      }

      // Ambient particles for heart and star
      if (!motion.matches) {
        if (kind === 'heart') {
          for (let i = 0; i < 3; i++) {
            const h = el('span', 'gift-mini-heart', ['♡', '♥', '♡'][i]);
            h.style.setProperty('--mx', `${(i - 1) * 14}px`);
            h.style.animationDelay = `${i * 0.5}s`;
            giftEl.append(h);
            giftRecord.particles.push(h);
          }
        } else if (kind === 'star') {
          for (let i = 0; i < 3; i++) {
            const s = el('span', 'gift-sparkle-particle', ['✦', '✧', '✦'][i]);
            s.style.top = `${-8 + (i % 2) * 14}px`;
            s.style.left = `${(i - 1) * 16 + 6}px`;
            s.style.animationDelay = `${i * 0.4}s`;
            giftEl.append(s);
            giftRecord.particles.push(s);
          }
        }
      }
    }, motion.matches ? 50 : 750);

    // Affectionate message bubble
    gt(() => {
      if (!currentGift) return;
      if (state.giftMessages !== false) {
        const msg = pickGiftMessage(kind);
        if (msg && panel.hidden && !dragging && !typing()) {
          bubble.textContent = msg;
          bubble.hidden = false;
          position();
          giftRecord.bubbleShown = true;
        }
      }
    }, motion.matches ? 100 : 1100);

    function fadeOutAndClose(delay = 800) {
      if (!currentGift) return;
      if (giftEl && giftEl.isConnected) {
        giftEl.classList.add('gift-fade-out');
      }
      if (giftRecord.bubbleShown) {
        bubble.hidden = true;
      }
      gt(() => {
        cancelGift();
      }, delay);
    }

    // Interaction handler
    function onInteract(e) {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      if (!currentGift || currentGift.interacted) return;
      currentGift.interacted = true;

      if (kind === 'present') {
        giftEl.classList.remove('gift-wiggle');
        giftEl.classList.add('opened');
        const surprises = ['🌸', '💖', '⭐'];
        const chosen = surprises[Math.floor(Math.random() * surprises.length)];
        const surpriseEl = giftEl.querySelector('.gift-surprise-item');
        if (surpriseEl) {
          surpriseEl.textContent = chosen;
        }

        if (!motion.matches) {
          const syms = ['✦', '✧', '♡', '·'];
          const dirs = [
            { x: -18, y: -26 },
            { x: 18, y: -28 },
            { x: -22, y: -12 },
            { x: 20, y: -14 }
          ];
          dirs.forEach((dir, i) => {
            const p = el('span', 'gift-pop-particle', syms[i]);
            p.style.setProperty('--px', `${dir.x}px`);
            p.style.setProperty('--py', `${dir.y}px`);
            giftEl.append(p);
            giftRecord.particles.push(p);
          });
        }

        clearPose();
        react('petting');
        state.happiness = Math.min(100, state.happiness + 5);
        if (meter) meter.style.width = `${state.happiness}%`;
        if (status) status.textContent = `♥ ${state.happiness}/100 · ${state.sleeping ? 'Dreaming of you' : state.happiness >= 90 ? 'Feeling adored' : 'Happy to be here'}`;
        void store({ happiness: state.happiness });

        if (state.giftMessages !== false) {
          const revMsg = pickGiftMessage('opened');
          if (revMsg) {
            bubble.textContent = revMsg;
            bubble.hidden = false;
            position();
            giftRecord.bubbleShown = true;
          }
        }

        gt(() => {
          fadeOutAndClose();
        }, motion.matches ? 2000 : 3800);
      } else {
        giftEl.classList.add('accepted');
        clearPose();
        pose('twitch', 600);
        state.happiness = Math.min(100, state.happiness + 5);
        if (meter) meter.style.width = `${state.happiness}%`;
        if (status) status.textContent = `♥ ${state.happiness}/100 · ${state.sleeping ? 'Dreaming of you' : state.happiness >= 90 ? 'Feeling adored' : 'Happy to be here'}`;
        void store({ happiness: state.happiness });

        if (!motion.matches) {
          const syms = ['♡', '✧', '✦'];
          const dirs = [{ x: -14, y: -20 }, { x: 14, y: -20 }, { x: 0, y: -26 }];
          dirs.forEach((dir, i) => {
            const p = el('span', 'gift-pop-particle', syms[i]);
            p.style.setProperty('--px', `${dir.x}px`);
            p.style.setProperty('--py', `${dir.y}px`);
            giftEl.append(p);
            giftRecord.particles.push(p);
          });
        }

        if (state.giftMessages !== false) {
          const accMsg = pickGiftMessage('accepted');
          if (accMsg) {
            bubble.textContent = accMsg;
            bubble.hidden = false;
            position();
            giftRecord.bubbleShown = true;
          }
        }

        gt(() => {
          fadeOutAndClose();
        }, motion.matches ? 1500 : 2600);
      }
    }

    giftEl.addEventListener('pointerdown', e => {
      e.stopPropagation();
    });
    giftEl.addEventListener('click', onInteract);
    giftEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        onInteract(e);
      }
    });

    // Expiration timer if ignored (12.5 seconds)
    gt(() => {
      if (!currentGift || currentGift.interacted) return;
      fadeOutAndClose();
    }, 12500);
  }

  globalThis.__lovebugGift = tryStartGift;

  function startQuickAction(action, toyKind) {
    cancelGreeting();
    const wantsBox = action === 'toy' && toyKind === 'box';
    if (wantsBox && (stroke || dragging || reactionKind === 'pickup' || performance.now() < menuPendingUntil)) {
      return 'Finish interacting with your kitten before opening the cozy box.';
    }
    if (action === 'toy' && toyKind === 'feather' && stroke?.active) {
      return 'Finish petting your kitten before starting the feather wand.';
    }
    endStroke();
    syncQuiet();
    resetRoutine(true);
    if (document.hidden) return 'Switch to the tab where you want to play.';
    if (quietReason === 'fullscreen') return 'Exit full screen to use this action.';
    if (quietReason === 'editing') return 'Leave the text field to play with your kitten.';
    if (action === 'gift' && !state.surpriseGifts) return 'Turn on Surprise gifts to deliver a gift.';
    if (action !== 'gift' && motion.matches) return 'This animation is paused while reduced motion is on.';
    if (!panel.hidden || dragging || typing()) return 'Close the care menu or finish interacting with the page, then try again.';

    if (wantsBox && (state.hidden || state.sleeping)) return 'Show and wake your kitten before opening the cozy box.';
    if (wantsBox && !boxTarget()) return 'Your kitten needs a little more room for the box. Try a wider window or move closer to an edge.';
    if (state.hidden || state.sleeping) void save({ hidden: false, sleeping: false });
    stopWalk(!wantsBox);
    clearPose();
    endReaction();
    cancelToy(!wantsBox);
    cancelPeekaboo(true);
    cancelGift();
    bubble.hidden = true;

    if (action === 'toy') {
      if (wantsBox) {
        if (!boxTarget()) return 'Make a little more room beside your kitten for the cozy box.';
        if (!tryStartToy('box')) return 'Your kitten is busy. Try the cozy box again in a moment.';
        return document.hasFocus() ? 'Cozy box time! 📦' : 'Close this popup to start cozy box time! 📦';
      }
      tryStartToy(toyKind);
      if (toyCleanup && toyKind === 'feather') return 'Drag the handle or feather. Lift for a jump, then release for a catch!';
      if (toyCleanup) return 'Playtime started with kitten! 🐾';
    } else if (action === 'gift') {
      tryStartGift();
      if (currentGift) return 'Gift delivered to your kitten! 🎁';
    } else {
      if (!getPeekabooTarget()) return 'Move your kitten closer to the left or right edge for peekaboo.';
      tryStartPeekaboo();
      if (peekaboo) return 'Peekaboo started! 🙈';
    }
    return 'Your kitten is busy. Try again in a moment.';
  }

  const quietGestures = [['grooming', 2100], ['yawning', 1650], ['tail-swish', 1450], ['curious', 1300]];
  let lastIdleGesture = null;
  function idleGesture() {
    if (!idleGestures.length) idleGestures = [...quietGestures];
    const choices = idleGestures.filter(([name]) => name !== lastIdleGesture);
    const gesture = choices[Math.floor(Math.random() * choices.length)];
    idleGestures.splice(idleGestures.indexOf(gesture), 1);
    const [name, duration] = gesture;
    lastIdleGesture = name;
    if (name === 'curious') curiousLook();
    else pose(name, duration);
  }

  function recoverActivities(now) {
    if (peekaboo && now >= peekaboo.until) cancelPeekaboo(true);
    if (toyCleanup && (now >= toyUntil || (walking && now >= walkUntil))) cancelToy();
    if (walking && !peekaboo && !toyCleanup && now >= walkUntil) stopWalk();
    if (currentGift && now >= currentGift.until) cancelGift();
    if (activePose && !toyCleanup && !currentGift && !peekaboo && now >= poseUntil) clearPose();
    if (reactionKind && now >= reactionUntil) finishReaction();
    if (!bubble.hidden && !currentGift && now >= bubbleUntil) bubble.hidden = true;
    if (state.sleeping && state.wakeAt !== null && now >= state.wakeAt && !dragging && panel.hidden) wakePet(true);
  }

  function runIdle() {
    const now = Date.now();
    const preset = activityPresets[state.activity];
    let retry = false;
    if (!isResting()) {
      recoverActivities(now);
      const foreground = document.hasFocus();
      if (foreground && shouldGift()) {
        tryStartGift();
      } else if (foreground && canIdle()) {
        idleCount++;
        if (routineStage === 'investigate') {
          curiousLook();
          routineStage = 'choose';
        } else if (routineStage === 'choose') {
          if (Math.random() < preset.play) {
            if (shouldPeekaboo() && Math.random() < .25) tryStartPeekaboo();
            else tryStartToy();
          } else pose('grooming', 2100);
          routineStage = 'settle';
        } else if (routineStage === 'settle') {
          pose(Math.random() < .55 ? 'tail-swish' : 'yawning', 1650);
          resetRoutine();
        } else if (now >= nextNap) {
          const target = nearbyNapTarget();
          if (!target || !explore(preset, target)) startRoutineNap(now, preset);
        } else if (now >= nextRoamAt) {
          if (!explore(preset)) { idleGesture(); resetRoutine(); }
        } else {
          const message = now - lastMessage >= preset.noteAfter && Math.random() < .3 ? randomMessage() : undefined;
          if (message !== undefined && say(message)) {
            previousRandomMessage = message;
            lastMessage = now;
          } else idleGesture();
        }
      } else retry = foreground && !state.sleeping && !motion.matches;
    }
    schedule(retry || roamInProgress || napWalk);
  }

  function startRoutineNap(now, preset) {
    napWalkTried = false;
    nextNap = now + between(preset.nap);
    save({ sleeping: true, wakeAt: now + 12000 + Math.random() * 5000 }, { autonomous: true });
  }

  function nearbyNapTarget() {
    const point = nearbyPointer;
    if (napWalkTried || !point || document.fullscreenElement || stroke || chasingYarn ||
        performance.now() >= point.expires || performance.now() < menuPendingUntil) return null;
    const rect = kitten.getBoundingClientRect();
    if (!outsideAndNearby(point.x, point.y, rect)) return null;
    const x = parseFloat(anchor.style.left), y = parseFloat(anchor.style.top);
    const maxX = Math.max(0, innerWidth - PET_SIZE);
    const centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
    const direction = Math.sign(point.x - centerX);
    if (!direction) return null;
    const initialDistance = Math.hypot(centerX - point.x, centerY - point.y);
    // Move toward companionship but leave a safe gap from the actual pointer.
    for (const step of [115, 95, 75, 60]) {
      const targetX = Math.max(0, Math.min(maxX, x + direction * step));
      const distance = Math.abs(targetX - x);
      const clearance = Math.hypot(centerX + targetX - x - point.x, centerY - point.y);
      if (distance >= 60 && clearance >= 110 && clearance <= initialDistance - 25)
        return { x: targetX, y, distance };
    }
    return null;
  }

  function schedule(retry = false) {
    clearTimeout(idleTimer);
    if (!globalThis.harness) {
      const preset = activityPresets[state.activity];
      let delay = retry ? 1000 : routineStage !== 'ready' ? 2400 + Math.random() * 1400 : between(preset.gap);
      if (!retry && routineStage === 'ready' && !state.sleeping && !motion.matches && document.hasFocus()) {
        delay = Math.min(delay, Math.max(1200, nextRoamAt - Date.now()));
      }
      idleDue = Date.now() + delay;
      idleTimer = setTimeout(runIdle, delay);
      return;
    }
    idleTimer = setTimeout(() => {
      if (!isResting()) {
        // Offer a note before selecting a pose; a visible bubble then blocks walking.
        if (Date.now() - lastMessage > 180000 && Math.random() < .14) {
          const message = randomMessage();
          if (message !== undefined && say(message)) { previousRandomMessage = message; lastMessage = Date.now(); }
        }
        if (shouldGift()) {
          tryStartGift();
        } else if (canIdle()) {
          idleCount++;
          const n = Math.random();
          // Keep the simulated timer scenarios deterministic.
          if (idleCount % 6 === 0 && idleCount % 18 !== 0) walk();
          else if (idleCount % 18 === 0) tryStartToy();
          else if (shouldPeekaboo()) tryStartPeekaboo();
          else if (n < .42) pose('blink', 650);
          else if (n < .62) curiousLook();
          else if (n < .78) pose('twitch', 600);
          else if (n < .9) pose('stretch', 1900);
          else if (n < .98) walk();
          else save({ sleeping: true });
        }
      }
      schedule();
    }, 3500 + Math.random() * 4000);
  }
  function explore(preset, napTarget = null) {
    if (!canIdle() || !document.hasFocus()) return false;
    const x = parseFloat(anchor.style.left), y = parseFloat(anchor.style.top);
    let target = napTarget;
    if (napTarget) {
      napWalk = napWalkTried = true;
    } else {
      const maxX = Math.max(0, innerWidth - PET_SIZE), maxY = Math.max(0, innerHeight - PET_SIZE);
      if (maxX < 36) return false;
      const desired = Math.min(maxX, between(preset.distance));
      const clamp = (v, max) => Math.max(0, Math.min(max, v));
      const candidates = [];
      // Mostly keep to the current lane; small diagonal visits near the edges.
      for (const direction of [-1, 1]) {
        for (const scale of [.75, 1, 1.25]) {
          const tx = clamp(x + direction * desired * scale, maxX);
          const ty = maxY > 160 && (tx < maxX * .22 || tx > maxX * .78) && Math.random() < .5
            ? clamp(y + (Math.random() < .5 ? -1 : 1) * Math.min(65, maxY * .12), maxY) : y;
          const distance = Math.hypot(tx - x, ty - y);
          if (Math.abs(tx - x) < Math.min(55, maxX * .25)) continue;
          const novelty = recentStops.length ? Math.min(...recentStops.map(stop => Math.hypot(tx - stop.x * maxX, ty - stop.y * maxY))) : desired;
          const edge = tx < maxX * .12 || tx > maxX * .88;
          candidates.push({ x: tx, y: ty, distance, score: novelty * .8 + Math.random() * desired * .7 + (edge ? 15 : 0) });
        }
      }
      target = candidates.sort((a, b) => b.score - a.score)[0];
      if (!target) return false;
      recentStops.push({ x: maxX ? x / maxX : 0, y: maxY ? y / maxY : 0 });
      if (recentStops.length > 4) recentStops.shift();
      roamInProgress = true;
    }
    walking = true;
    anchor.classList.add('walking');
    anchor.classList.toggle('facing-left', target.x < x);
    const generation = ++walkGeneration;
    const duration = Math.max(650, target.distance / between(preset.speed) * 1000);
    const started = performance.now();
    walkUntil = Date.now() + duration + 1000;
    syncGait(0, 0, duration, target.x < x, true);
    function frame(now) {
      if (generation !== walkGeneration || !walking) return;
      if (isResting() || !document.hasFocus() || state.sleeping || motion.matches || !panel.hidden || dragging || activePose || reactionKind || typing()) {
        stopWalk(false); return;
      }
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      const eased = rampProgress(progress);
      syncGait(target.distance * eased, progress, duration, target.x < x, true);
      rememberPixels(x + (target.x - x) * eased, y + (target.y - y) * eased);
      position();
      if (progress < 1) walkFrame = requestAnimationFrame(frame);
      else {
        roamInProgress = false;
        stopWalk(false);
        if (napTarget) startRoutineNap(Date.now(), preset);
        else routineStage = 'investigate';
        schedule();
      }
    }
    walkFrame = requestAnimationFrame(frame);
    return true;
  }

  function walk() {
    if (!canIdle()) return;
    walking = true; anchor.classList.add('walking');
    const generation = ++walkGeneration;
    const x = parseFloat(anchor.style.left), max = Math.max(0, innerWidth - PET_SIZE);
    const stride = globalThis.harness ? 65 : (110 + Math.floor(Math.random() * 90));
    const direction = x > max - stride ? -1 : x < stride ? 1 : Math.random() < .5 ? -1 : 1;
    anchor.classList.toggle('facing-left', direction < 0);
    const target = Math.max(0, Math.min(max, x + direction * stride));
    const started = performance.now();
    const duration = globalThis.harness ? 1700 : Math.round((Math.abs(target - x) / 65) * 1100);
    walkUntil = Date.now() + (duration || 1700) + 1000;
    if (target === x) { stopWalk(); return idleGesture(); }
    function frame(now) {
      if (generation !== walkGeneration || !walking) return;
      if (isResting() || state.sleeping || motion.matches || !panel.hidden || dragging || activePose || reactionKind) { stopWalk(); return; }
      const p = Math.min(1, (now - started) / (duration || 1700));
      // Keep render() and position() on the live position, not the pre-walk save.
      rememberPixels(x + (target - x) * p, parseFloat(anchor.style.top));
      position();
      if (p < 1) walkFrame = requestAnimationFrame(frame);
      else stopWalk();
    }
    walkFrame = requestAnimationFrame(frame);
  }
  async function init() {
    const cssResponse = await fetch(chrome.runtime.getURL('pet.css'));
    if (!cssResponse.ok) throw Error('Cannot load pet.css');
    const css = await cssResponse.text();
    // Decode the base atlas before mounting the pet.
    const spriteUrl = chrome.runtime.getURL('pet-sprites-hd.png');
    const atlas = new Image(); atlas.src = spriteUrl; await atlas.decode();
    const playAtlasUrl = chrome.runtime.getURL('pet-play-hd.png');
    const eatAtlasUrl = chrome.runtime.getURL('pet-eat-hd.png');
    const gestureAtlasUrl = chrome.runtime.getURL('pet-gestures-hd.png');
    const restAtlasUrl = chrome.runtime.getURL('pet-rest-hd.png');
    const pickupAtlasUrl = chrome.runtime.getURL('pet-pickup-hd.png');
    const boxAtlasUrl = chrome.runtime.getURL('pet-box-hd.png');
    host = document.createElement('little-lovebug'); root = host.attachShadow({ mode: 'closed' });
    const style = el('style'); style.textContent = css; root.append(style);
    anchor = el('div', 'anchor'); kitten = el('button', 'kitten'); kitten.type = 'button'; kitten.setAttribute('aria-expanded', 'false');
    const sprite = el('span', 'sprite'); sprite.setAttribute('aria-hidden', 'true');
    sprite.style.backgroundImage = 'url("' + spriteUrl + '")';
    const sleepZ = el('span', 'sprite-z', 'z Z'); sleepZ.setAttribute('aria-hidden', 'true');
    const gesture = el('span', 'gesture'); gesture.append(sprite);
    gesture.style.setProperty('--pet-atlas', sprite.style.backgroundImage);
    gesture.style.setProperty('--play-atlas', 'url("' + playAtlasUrl + '")');
    gesture.style.setProperty('--eat-atlas', 'url("' + eatAtlasUrl + '")');
    gesture.style.setProperty('--gesture-atlas', 'url("' + gestureAtlasUrl + '")');
    gesture.style.setProperty('--rest-atlas', 'url("' + restAtlasUrl + '")');
    gesture.style.setProperty('--pickup-atlas', 'url("' + pickupAtlasUrl + '")');
    anchor.style.setProperty('--box-atlas', 'url("' + boxAtlasUrl + '")');

    kitten.append(gesture, sleepZ);
    panel = el('section', 'panel'); panel.hidden = true; panel.setAttribute('aria-label', 'Kitten care');
    title = el('div', 'title'); status = el('div', 'sub'); const track = el('div', 'meter'); meter = el('span'); track.append(meter);
    const actions = el('div', 'actions'); const rename = el('form', 'rename'); rename.hidden = true;
    const input = el('input'); input.maxLength = 30; input.setAttribute('aria-label', 'New kitten name'); const submit = el('button', '', 'Save'); submit.type = 'submit'; rename.append(input, submit);
    rename.addEventListener('submit', event => { event.preventDefault(); save({ name: input.value.trim().slice(0, 30) || 'Lovebug' }); rename.hidden = true; position(); });
    const callbacks = {
      'Pet': () => { save({ happiness: Math.min(100, state.happiness + 5), sleeping: false }); react('petting'); },
      'Feed': () => { save({ happiness: Math.min(100, state.happiness + 8), sleeping: false }); react('feeding'); },
      'Play': () => {
        if (boxSession) cancelToy(false);
        panel.hidden = true; bubble.hidden = true; kitten.setAttribute('aria-expanded', 'false');
        if (reactionKind === 'feeding') endReaction();
        save({ happiness: Math.min(100, state.happiness + 6), sleeping: false });
        stopWalk(false); clearPose();
        tryStartToy('yarn');
      },
      'Sleep': () => save({ sleeping: true }), 'Wake up': () => wakePet(),
      'Rename': () => { rename.hidden = !rename.hidden; input.value = state.name; position(); if (!rename.hidden) input.focus(); },
      'Hide': () => save({ hidden: true })
    };
    for (const [label, callback] of Object.entries(callbacks)) {
      const button = el('button', label === 'Hide' ? 'action-hide' : '', label);
      button.type = 'button';
      button.addEventListener('click', callback);
      actions.append(button);
      actionButtons[label] = button;
    }
    panel.append(title, status, track, actions, rename); bubble = el('div', 'bubble'); bubble.hidden = true; reaction = el('div', 'reaction');
    reaction.setAttribute('aria-hidden', 'true');

    anchor.append(kitten, panel, bubble, reaction); root.append(anchor);
    try { state = clean(await chrome.storage.local.get(defaults)); } catch { /* defaults */ }
    if (state.giftFrequency !== defaults.giftFrequency) giftCooldown = getGiftInterval(state.giftFrequency);
    document.documentElement.append(host); syncQuiet(); render();
    addEventListener('pointermove', observeNearbyPointer, { capture: true, passive: true });
    for (const type of ['pointerdown', 'pointercancel', 'wheel', 'keydown']) {
      addEventListener(type, clearNearbyPointer, { capture: true, passive: true });
    }
    kitten.addEventListener('pointerenter', clearNearbyPointer);
    kitten.addEventListener('pointerenter', curiousLook);
    kitten.addEventListener('pointermove', e => {
      if (!boxSession) followStroke(e);
    });
    for (const type of ['pointerleave', 'pointerdown', 'pointercancel', 'lostpointercapture']) {
      kitten.addEventListener(type, endStroke);
    }
    kitten.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      cancelGreeting();
      draggedClick = false;
      resetRoutine(true);
      const wasPeeking = Boolean(peekaboo);
      stopWalk(); clearPose(); endReaction(); cancelToy(); cancelPeekaboo(true); cancelGift();
      if (wasPeeking) position();
      dragging = { id: e.pointerId, x: e.clientX, y: e.clientY, left: parseFloat(anchor.style.left), top: parseFloat(anchor.style.top) }; moved = false;
      kitten.setPointerCapture(e.pointerId);
    });
    kitten.addEventListener('pointermove', e => {
      if (!dragging || dragging.id !== e.pointerId) return;
      const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
      if (!moved && Math.hypot(dx, dy) > 9) {
        moved = draggedClick = true;
        clearTimeout(clickTimer);
        menuPendingUntil = 0;
        if (!state.sleeping && !isResting() && !motion.matches && !reactionKind) {
          dragging.lookX = dragging.x;
          dragging.lookColumn = 0;
          reactionKind = 'pickup';
          reactionUntil = Infinity;
          anchor.classList.add('pickup');
        }
      }
      if (!moved) return;
      holdPickup(e.clientX);
      panel.hidden = bubble.hidden = true;
      const mx = Math.max(0, innerWidth - PET_SIZE), my = Math.max(0, innerHeight - PET_SIZE);
      state.position = { x: mx ? Math.max(0, Math.min(mx, dragging.left + dx)) / mx : 0, y: my ? Math.max(0, Math.min(my, dragging.top + dy)) / my : 0 }; position();
    });
    const release = e => {
      if (!dragging || dragging.id !== e.pointerId) return;
      const land = e.type === 'pointerup' && moved && reactionKind === 'pickup' &&
        !state.sleeping && !isResting() && !motion.matches;
      if (e.type === 'pointercancel') moved = true;
      if (moved) void save({ position: state.position });
      dragging = null;
      if (land) landPickup();
    };
    kitten.addEventListener('pointerup', release);
    kitten.addEventListener('pointercancel', release);
    kitten.addEventListener('lostpointercapture', release);
    kitten.addEventListener('click', e => {
      if (moved && e.detail !== 0) { moved = false; return; }
      if (e.detail > 1) return;
      cancelGreeting();
      endPickup();
      endStroke();
      unlockPurr(e);
      menuPendingUntil = e.detail === 0 ? 0 : performance.now() + 220;
      clearTimeout(clickTimer);
      const openMenu = () => {
        menuPendingUntil = 0;
        endStroke();
        resetRoutine(true);
        stopWalk(); clearPose();
        if (chasingYarn || boxSession) cancelToy(false);
        cancelPeekaboo(true); cancelGift();
        if (state.sleeping) wakePet();
        panel.hidden = !panel.hidden; bubble.hidden = true; kitten.setAttribute('aria-expanded', String(!panel.hidden)); position();
      };
      if (e.detail === 0) { openMenu(); return; }
      clickTimer = setTimeout(openMenu, 220);
    });
    kitten.addEventListener('dblclick', e => {
      menuPendingUntil = 0;
      endStroke();
      clearTimeout(clickTimer);
      if (moved || draggedClick) { moved = draggedClick = false; return; }
      panel.hidden = true; bubble.hidden = true; kitten.setAttribute('aria-expanded', 'false');
      cancelToy(); cancelPeekaboo(true); cancelGift(); callbacks['Pet']();
    });
    document.addEventListener('pointerdown', e => { if (!e.composedPath().includes(host)) { panel.hidden = true; kitten.setAttribute('aria-expanded', 'false'); } }, true);
    // Closed shadow roots retarget their input events to the pet host. Keep
    // rename keystrokes from bubbling into a site's keyboard shortcuts.
    for (const type of ['keypress', 'keyup', 'beforeinput', 'input']) {
      root.addEventListener(type, e => {
        if (e.composedPath().includes(rename)) e.stopPropagation();
      });
    }
    root.addEventListener('keydown', e => {
      if (e.composedPath().includes(rename)) e.stopPropagation();
      if (e.key === 'Escape' && !e.isComposing) {
        cancelGreeting();
        if (chasingYarn || boxSession) cancelToy(false);
        panel.hidden = true; kitten.setAttribute('aria-expanded', 'false'); kitten.focus();
      }
    });
    document.addEventListener('keydown', () => {
      if (typing()) cancelGreeting();
      endStroke(); bubble.hidden = true;
    }, true);
    document.addEventListener('focusin', () => {
      if (typing()) cancelGreeting();
      clearNearbyPointer(); endStroke(); syncQuiet();
    }, true);
    document.addEventListener('focusout', () => queueMicrotask(syncQuiet), true);
    document.addEventListener('fullscreenchange', syncQuiet, true);
    greetingForeground = isGreetingForeground();
    addEventListener('pageshow', () => { syncQuiet(); syncGreetingForeground(); });
    addEventListener('focus', syncGreetingForeground);
    addEventListener('blur', () => {
      syncGreetingForeground();
      endPickup(); clearNearbyPointer(); endStroke(); releasePurr(); if (chasingYarn || boxSession?.started) cancelToy(false);
    });
    addEventListener('pagehide', () => {
      cancelGreeting();
      greetingForeground = false;
      awaySince = null;
      wokeWhileAway = false;
      endPickup(); clearNearbyPointer(); endStroke(); releasePurr(); if (boxSession) cancelToy(false);
    });
    addEventListener('resize', () => {
      cancelGreeting();
      endStroke();
      resetRoutine(true);
      stopWalk(); clearPose(); cancelToy(); cancelPeekaboo(true); cancelGift();
      stopDrag();
      position();
    });
    document.addEventListener('visibilitychange', () => {
      syncGreetingForeground();
      clearNearbyPointer();
      if (document.hidden && boxSession) cancelToy(false);
      if (isResting()) {
        pauseActivities();
      } else if (state.sleeping) {
        scheduleSleepPoseChange();
        scheduleDreamBubble();
      }
      anchor.classList.toggle('paused', isResting());
      scheduleAutoWake();
    });
    motion.addEventListener('change', () => {
      cancelGreeting();
      endPickup();
      endStroke();
      if (motion.matches) releasePurr();
      if (motion.matches) {
        resetRoutine(true);
        stopWalk(); clearPose(); cancelToy(); cancelPeekaboo(true); cancelGift();
        // Clear pose change timer when motion is reduced
        clearTimeout(sleepPoseTimer); sleepPoseTimer = null;
        // Clear dream bubbles when reduced motion is enabled
        clearTimeout(dreamBubbleTimer); dreamBubbleTimer = null;
        anchor.querySelectorAll('.dream-bubble').forEach(el => el.remove());
      } else if (state.sleeping) {
        // Resume scheduled pose changes and dream bubbles if now sleeping
        scheduleSleepPoseChange();
        scheduleDreamBubble();
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const patch = {};
      for (const key of Object.keys(defaults)) if (changes[key]) patch[key] = changes[key].newValue ?? defaults[key];
      // A local drag owns its live position until release; unrelated tab updates
      // may still update name, happiness and visibility without moving the kitten.
      if (patch.position?.writer === positionWriter) delete patch.position;
      if ('position' in patch || 'happiness' in patch) cancelGreeting();
      if (Object.keys(patch).length) endPickup();
      if (dragging) delete patch.position;
      else if ('position' in patch) {
        endStroke();
        resetRoutine(true);
        recentStops = [];
        cancelPeekaboo(false); cancelToy(false); stopWalk(false);
      }
      if (patch.hidden || patch.sleeping || patch.surpriseGifts === false) { resetRoutine(true); stopWalk(); clearPose(); cancelToy(); cancelPeekaboo(true); cancelGift(); }
      // Happiness-only notifications include our own reward. Keep the live pose intact.
      if ('purrEnabled' in patch && patch.purrEnabled !== true) releasePurr();
      if (patch.hidden || patch.sleeping || 'activity' in patch || patch.surpriseGifts === false) endStroke();
      const previousActivity = state.activity;
      const previousGiftFrequency = state.giftFrequency;
      state = clean({ ...state, ...patch }); render();
      if (state.giftFrequency !== previousGiftFrequency) giftCooldown = getGiftInterval(state.giftFrequency);
      if (state.activity !== previousActivity) {
        idleCount = 0;
        if (roamInProgress) stopWalk(false);
        resetRoutine();
        nextRoamAt = Math.max(nextRoamAt, Date.now() + activityPresets[state.activity].gap[1] + 1000);
        schedule();
      }
    });
    chrome.runtime.onMessage.addListener((message, _sender, respond) => {
      if (message?.type !== 'lovebug:quick-action' || !['toy', 'gift', 'peekaboo'].includes(message.action)) return;
      if (reactionKind === 'landing') endPickup();
      respond({ status: startQuickAction(message.action, message.toyKind || 'yarn') });
    });
    if (!globalThis.harness) {
      const optionalAtlasUrls = [playAtlasUrl, eatAtlasUrl, gestureAtlasUrl, restAtlasUrl, pickupAtlasUrl, boxAtlasUrl];
      let nextAtlas = 0;
      let prewarmCallback = null;
      let warmingAtlas = null;
      const canPrewarm = () => !isResting() && document.hasFocus();
      const stopPrewarm = () => {
        if (prewarmCallback !== null) {
          cancelIdleCallback(prewarmCallback);
          prewarmCallback = null;
        }
        warmingAtlas?.removeAttribute('src');
      };
      syncAtlasPrewarm = () => {
        if (!canPrewarm()) {
          stopPrewarm();
          return;
        }
        if (prewarmCallback !== null || warmingAtlas || nextAtlas === optionalAtlasUrls.length) return;
        prewarmCallback = requestIdleCallback(async () => {
          prewarmCallback = null;
          if (!canPrewarm()) return;
          const image = new Image();
          warmingAtlas = image;
          image.src = optionalAtlasUrls[nextAtlas++];
          try {
            await image.decode();
          } catch {
            // CSS can request this atlas when its pose is used.
          } finally {
            warmingAtlas = null;
            syncAtlasPrewarm();
          }
        });
      };
      addEventListener('focus', syncAtlasPrewarm);
      addEventListener('blur', stopPrewarm);
      addEventListener('pageshow', syncAtlasPrewarm);
      document.addEventListener('visibilitychange', syncAtlasPrewarm);
      syncAtlasPrewarm();

      const preset = activityPresets[state.activity];
      nextRoamAt = Date.now() + (state.activity === 'calm' ? between(preset.roam) : state.activity === 'playful' ? 10000 : 15000);
      addEventListener('blur', () => {
        if (roamInProgress) stopWalk(false);
        if (routineStage !== 'ready') resetRoutine(true);
      });
    }
    schedule();
    // Recover stalled transitions or a dropped idle timer without requiring input.
    setInterval(() => {
      if (document.hidden) return;
      if (!host.isConnected && document.documentElement) document.documentElement.append(host);
      if (globalThis.harness || isResting()) return;
      const now = Date.now();
      if (now >= idleDue) runIdle();
      else recoverActivities(now);
    }, 2000);
  }
  init().catch(error => { console.warn('Little Lovebug could not start:', error.message); globalThis.__littleLovebug = false; });
})();
