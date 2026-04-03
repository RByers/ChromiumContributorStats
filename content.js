// Chromium Contributor Stats - content script
// Highlights gr-account-label chips for known Chromium committers (CQ+2 capable).

const STYLE_RULE = `
  gr-account-label[data-chromium-committer="true"] {
    background: #e6f4ea;
    border-radius: 4px;
  }
`;

// CSS from the main document can't reach elements inside shadow roots, so we
// inject one <style> per shadow root that contains gr-account-label elements.
function ensureStyleIn(root) {
  if (root._chromiumCommitterStyled) return;
  root._chromiumCommitterStyled = true;
  const s = document.createElement('style');
  s.textContent = STYLE_RULE;
  root.appendChild(s);
}

// gr-change-view lives two shadow roots deep from document.
function getChangeView() {
  return document.querySelector('gr-app')
    ?.shadowRoot?.querySelector('gr-app-element')
    ?.shadowRoot?.querySelector('gr-change-view');
}

// Set data-chromium-committer on a single chip based on its account ID.
function stampChip(el) {
  const accountId = el.account?._account_id;
  if (accountId == null) return;
  const cqAll = getChangeView()?.change?.labels?.['Commit-Queue']?.all ?? [];
  const approval = cqAll.find(a => a._account_id === accountId);
  const isCommitter = (approval?.permitted_voting_range?.max ?? 0) >= 2;
  el.setAttribute('data-chromium-committer', String(isCommitter));
  ensureStyleIn(el.getRootNode());
}

// Walk all shadow DOMs and stamp every gr-account-label found.
function stampAllChips() {
  function walk(root) {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName.toLowerCase() === 'gr-account-label') stampChip(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  }
  walk(document);
}

// Poll until change data is available, then keep stamping to catch lazily
// rendered chips (e.g. expanding the CC list).
let pollId = null;
function startPolling() {
  clearInterval(pollId);
  pollId = setInterval(() => {
    if (getChangeView()?.change?.labels) stampAllChips();
  }, 500);
}

// Detect SPA navigation between changes.
const origPushState = history.pushState.bind(history);
history.pushState = (...args) => { origPushState(...args); startPolling(); };
window.addEventListener('popstate', startPolling);

startPolling();
