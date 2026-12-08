const btnComments = document.getElementById('btn-grab-comments');
const btnFollowers = document.getElementById('btn-grab-followers');
const btnStop = document.getElementById('btn-stop');
const pageHint = document.getElementById('page-hint');
const statusBox = document.getElementById('status-box');
const statusTitle = document.getElementById('status-title');
const statusDetail = document.getElementById('status-detail');

function setStatus(title, detail, isError = false) {
  statusBox.hidden = false;
  statusTitle.textContent = title;
  statusTitle.style.color = isError ? '#f43f5e' : '#22c55e';
  statusDetail.textContent = detail;
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function ensureContentScript(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
  } catch {}
}

async function sendToInstagramTab(type) {
  const tab = await getActiveTab();
  if (!tab || !tab.url || !tab.url.includes('instagram.com')) {
    setStatus('Not on Instagram', 'Open an Instagram Reel, Post, or Profile tab first.', true);
    return;
  }
  await ensureContentScript(tab.id);
  chrome.tabs.sendMessage(tab.id, { type }, () => {
    if (chrome.runtime.lastError) {
      setStatus('Refresh Instagram Tab', 'Reload the Instagram page once and click again.', true);
    }
  });
}

btnComments.addEventListener('click', () => {
  btnStop.hidden = false;
  setStatus('Starting...', 'Scrolling and collecting comments on this Instagram page...');
  sendToInstagramTab('START_GRAB_COMMENTS');
});

btnFollowers.addEventListener('click', () => {
  btnStop.hidden = false;
  setStatus('Starting...', 'Reading the open Followers popup...');
  sendToInstagramTab('START_GRAB_FOLLOWERS');
});

btnStop.addEventListener('click', () => {
  sendToInstagramTab('STOP_GRAB');
  setStatus('Stopping...', 'Exporting everything collected so far...');
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'IG_GRAB_PROGRESS') {
    setStatus(msg.title || 'Working...', msg.detail || '', Boolean(msg.error));
    btnStop.hidden = !msg.running;
  }
});

// Show current tab context on popup open
getActiveTab().then((tab) => {
  if (tab && tab.url && tab.url.includes('instagram.com')) {
    if (/\/(reel|reels|p|tv)\//i.test(tab.url)) {
      pageHint.textContent = 'Instagram video detected — ready to grab comments!';
    } else {
      pageHint.textContent = 'Instagram profile detected — open Followers to grab.';
    }
  } else {
    pageHint.textContent = 'Switch to an Instagram tab to use the grabber.';
    btnComments.disabled = true;
    btnFollowers.disabled = true;
  }
});
