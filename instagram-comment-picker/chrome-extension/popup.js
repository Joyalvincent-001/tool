const btnComments = document.getElementById('btn-grab-comments');
const btnFollowers = document.getElementById('btn-grab-followers');
const btnStop = document.getElementById('btn-stop');
const btnVerify = document.getElementById('btn-verify-candidates');
const verifyHandlesInput = document.getElementById('verify-handles');
const verifyResults = document.getElementById('verify-results');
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

function cleanHandle(raw) {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '')
    .replace(/[^a-zA-Z0-9._]/g, '')
    .toLowerCase();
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

async function sendToInstagramTab(payload) {
  const tab = await getActiveTab();
  if (!tab || !tab.url || !tab.url.includes('instagram.com')) {
    setStatus('Not on Instagram', 'Open an Instagram Reel, Post, or Profile tab first.', true);
    return;
  }
  await ensureContentScript(tab.id);
  chrome.tabs.sendMessage(tab.id, payload, () => {
    if (chrome.runtime.lastError) {
      setStatus('Refresh Instagram Tab', 'Reload the Instagram page once and click again.', true);
    }
  });
}

btnComments.addEventListener('click', () => {
  btnStop.hidden = false;
  setStatus('Starting...', 'Scrolling and collecting comments on this Instagram page...');
  sendToInstagramTab({ type: 'START_GRAB_COMMENTS' });
});

btnFollowers.addEventListener('click', () => {
  btnStop.hidden = false;
  setStatus('Starting...', 'Reading the open Followers popup...');
  sendToInstagramTab({ type: 'START_GRAB_FOLLOWERS' });
});

btnVerify.addEventListener('click', () => {
  const handles = Array.from(
    new Set(
      String(verifyHandlesInput.value || '')
        .split(/[\r\n,;\s]+/)
        .map(cleanHandle)
        .filter(Boolean)
    )
  );
  if (handles.length === 0) {
    setStatus('Enter Username(s)', 'Paste at least one @username to check in the open Followers popup.', true);
    return;
  }
  verifyResults.hidden = true;
  verifyResults.innerHTML = '';
  btnStop.hidden = false;
  setStatus('Checking Organizer Followers...', `Searching ${handles.length} user(s) via Instagram Followers Search...`);
  sendToInstagramTab({ type: 'START_VERIFY_CANDIDATES', handles });
});

btnStop.addEventListener('click', () => {
  sendToInstagramTab({ type: 'STOP_GRAB' });
  setStatus('Stopping...', 'Finishing up...');
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'IG_GRAB_PROGRESS') {
    setStatus(msg.title || 'Working...', msg.detail || '', Boolean(msg.error));
    btnStop.hidden = !msg.running;
    if (Array.isArray(msg.verifyResults) && msg.verifyResults.length > 0) {
      verifyResults.hidden = false;
      verifyResults.innerHTML = msg.verifyResults
        .map(
          (r) =>
            `<div class="verify-item ${r.follows ? 'verify-yes' : 'verify-no'}"><span>@${r.handle}</span><strong>${r.follows ? '✓ Follows' : '✗ Not found'}</strong></div>`
        )
        .join('');
    }
  }
});

// Show current tab context on popup open
getActiveTab().then((tab) => {
  if (tab && tab.url && tab.url.includes('instagram.com')) {
    if (/\/(reel|reels|p|tv)\//i.test(tab.url)) {
      pageHint.textContent = 'Instagram video detected — ready to grab comments!';
    } else {
      pageHint.textContent = 'Instagram profile detected — open Followers to grab or verify users.';
    }
  } else {
    pageHint.textContent = 'Switch to an Instagram tab to use the grabber.';
    btnComments.disabled = true;
    btnFollowers.disabled = true;
    btnVerify.disabled = true;
  }
});
