'use strict';
const toggle = document.getElementById('visible');
const petName = document.getElementById('name');
const status = document.getElementById('status');
const giftsToggle = document.getElementById('surpriseGifts');
const giftOptions = document.getElementById('giftOptions');
const frequencySelect = document.getElementById('giftFrequency');
const messagesToggle = document.getElementById('giftMessages');
const activitySelect = document.getElementById('activity');
const purrToggle = document.getElementById('purrEnabled');
const renameToggle = document.getElementById('renameToggle');
const renameForm = document.getElementById('renameForm');
const renameName = document.getElementById('renameName');
const renameSave = document.getElementById('renameSave');
const renameCancel = document.getElementById('renameCancel');

function closeRename() {
  renameForm.hidden = true;
  renameToggle.setAttribute('aria-expanded', 'false');
  renameToggle.focus();
}

renameToggle.addEventListener('click', () => {
  if (!renameForm.hidden) { closeRename(); return; }
  renameName.value = petName.textContent || 'Lovebug';
  renameForm.hidden = false;
  renameToggle.setAttribute('aria-expanded', 'true');
  renameName.focus();
  renameName.select();
});
renameCancel.addEventListener('click', closeRename);
renameForm.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    event.stopPropagation();
    closeRename();
  }
});
renameForm.addEventListener('submit', async event => {
  event.preventDefault();
  const name = renameName.value.trim().slice(0, 30) || 'Lovebug';
  renameSave.disabled = true;
  try {
    await chrome.storage.local.set({name});
    petName.textContent = name;
    closeRename();
    status.textContent = 'Kitten name saved.';
  } catch {
    status.textContent = 'Could not save the kitten name. Please try again.';
  } finally {
    renameSave.disabled = false;
  }
});

function showActivity(value) {
  activitySelect.value = ['calm', 'normal', 'playful'].includes(value) ? value : 'normal';
}

function display(data) {
  petName.textContent = typeof data.name === 'string' ? data.name : 'Lovebug';
  toggle.checked = !data.hidden;
  status.textContent = data.hidden ? 'Resting here until you need a little love ♡' : 'With you on ordinary webpages ♡';
  if (giftsToggle) {
    giftsToggle.checked = data.surpriseGifts !== false;
    if (giftOptions) giftOptions.hidden = !giftsToggle.checked;
  }
  if (frequencySelect && data.giftFrequency) {
    frequencySelect.value = data.giftFrequency;
  }
  if (messagesToggle) {
    messagesToggle.checked = data.giftMessages !== false;
  }
}

chrome.storage.local.get({
  name: 'Lovebug',
  hidden: false,
  surpriseGifts: true,
  giftFrequency: 'normal',
  giftMessages: true,
  purrEnabled: false,
  activity: 'normal'
}).then(data => {
  display(data);
  showActivity(data.activity);
  if (purrToggle) purrToggle.checked = data.purrEnabled === true;
}).catch(() => { status.textContent = 'Storage is unavailable. Try opening this again.'; });

if (purrToggle) purrToggle.addEventListener('change', async () => {
  const enabled = purrToggle.checked;
  purrToggle.disabled = true;
  try {
    await chrome.storage.local.set({ purrEnabled: enabled });
  } catch {
    purrToggle.checked = !enabled;
    status.textContent = 'Could not save the purr setting. Try again.';
  } finally {
    purrToggle.disabled = false;
  }
});

activitySelect.addEventListener('change', async () => {
  try {
    await chrome.storage.local.set({ activity: activitySelect.value });
  } catch {
    status.textContent = 'Could not save the activity setting. Try again.';
    const data = await chrome.storage.local.get({ activity: 'normal' }).catch(() => ({}));
    showActivity(data.activity);
  }
});

toggle.addEventListener('change', async () => {
  try {
    await chrome.storage.local.set({ hidden: !toggle.checked });
    display({
      name: petName.textContent,
      hidden: !toggle.checked,
      surpriseGifts: giftsToggle ? giftsToggle.checked : true,
      giftFrequency: frequencySelect ? frequencySelect.value : 'normal',
      giftMessages: messagesToggle ? messagesToggle.checked : true
    });
  } catch {
    toggle.checked = !toggle.checked;
    status.textContent = 'Could not save. Please try again.';
  }
});

if (giftsToggle) {
  giftsToggle.addEventListener('change', async () => {
    try {
      if (giftOptions) giftOptions.hidden = !giftsToggle.checked;
      await chrome.storage.local.set({ surpriseGifts: giftsToggle.checked });
    } catch {
      giftsToggle.checked = !giftsToggle.checked;
      if (giftOptions) giftOptions.hidden = !giftsToggle.checked;
    }
  });
}

if (frequencySelect) {
  frequencySelect.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({ giftFrequency: frequencySelect.value });
    } catch {
      // keep current
    }
  });
}

if (messagesToggle) {
  messagesToggle.addEventListener('change', async () => {
    try {
      await chrome.storage.local.set({ giftMessages: messagesToggle.checked });
    } catch {
      messagesToggle.checked = !messagesToggle.checked;
    }
  });
}

let latestAction = 0;
for (const [buttonId, action, toyKind] of [
  ['btnGiftNow', 'gift'],
  ['btnToyNow', 'toy'],
  ['btnFeatherNow', 'toy', 'feather'],
  ['btnBoxNow', 'toy', 'box'],
  ['btnPeekNow', 'peekaboo']
]) {
  document.getElementById(buttonId).addEventListener('click', async () => {
    const request = ++latestAction;
    let feedback = 'Open or refresh an ordinary webpage, then try again.';
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id != null) {
        const response = await chrome.tabs.sendMessage(tab.id, {
          type: 'lovebug:quick-action', action, ...(toyKind ? { toyKind } : {})
        });
        if (response?.status) feedback = response.status;
      }
    } catch {
      // Restricted pages and tabs that need a reload have no content-script receiver.
    }
    if (request === latestAction) status.textContent = feedback;
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.name) petName.textContent = changes.name.newValue || 'Lovebug';
  if (changes.hidden) toggle.checked = !changes.hidden.newValue;
  if (changes.activity) showActivity(changes.activity.newValue);
  if (changes.purrEnabled && purrToggle) purrToggle.checked = changes.purrEnabled.newValue === true;
  if (changes.surpriseGifts && giftsToggle) {
    giftsToggle.checked = changes.surpriseGifts.newValue !== false;
    if (giftOptions) giftOptions.hidden = !giftsToggle.checked;
  }
  if (changes.giftFrequency && frequencySelect) {
    frequencySelect.value = changes.giftFrequency.newValue || 'normal';
  }
  if (changes.giftMessages && messagesToggle) {
    messagesToggle.checked = changes.giftMessages.newValue !== false;
  }
});
