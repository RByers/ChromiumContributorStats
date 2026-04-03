// Chromium Contributor Stats - content script
// Highlights gr-account-chip elements for Chromium committers (CQ+2 capable).

// The chip's own shadow root has a div.container with a white background that
// covers any background set on the host. Use :host() to target from within.
const CHIP_STYLE = `
  :host([data-chromium-committer="true"]) .container {
    background: #e6f4ea;
  }
`;

// Inject our style into a chip's shadow root (once per root).
function ensureChipStyle(chip) {
  const sr = chip.shadowRoot;
  if (!sr || sr._chromiumCommitterStyled) return;
  sr._chromiumCommitterStyled = true;
  const s = document.createElement('style');
  s.textContent = CHIP_STYLE;
  sr.appendChild(s);
}

function isCommitter(cqAll, accountId) {
  const approval = cqAll.find(a => a._account_id === accountId);
  return (approval?.permitted_voting_range?.max ?? 0) >= 2;
}

// Walk all shadow roots and stamp every gr-account-chip element.
function stampAllChips(cqAll) {
  (function walk(root) {
    for (const el of root.querySelectorAll('gr-account-chip')) {
      const accountId = el.account?._account_id;
      if (accountId == null) continue;
      el.setAttribute('data-chromium-committer', String(isCommitter(cqAll, accountId)));
      ensureChipStyle(el);
    }
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  })(document);
}

// Called when gr-change-view receives new change data. Wait one animation frame
// for Lit to render the chips, then stamp them.
function onChangeData(change) {
  const cqAll = change?.labels?.['Commit-Queue']?.all ?? [];
  if (cqAll.length === 0) return;
  requestAnimationFrame(() => stampAllChips(cqAll));
}

// Intercept the `change` property setter on gr-change-view's prototype so we
// know exactly when new change data arrives — no polling needed.
const GrChangeView = customElements.get('gr-change-view');
if (GrChangeView) {
  const desc = Object.getOwnPropertyDescriptor(GrChangeView.prototype, 'change');
  if (desc?.set) {
    Object.defineProperty(GrChangeView.prototype, 'change', {
      get: desc.get,
      set: function (val) {
        desc.set.call(this, val);
        onChangeData(val);
      },
      configurable: true,
      enumerable: desc.enumerable,
    });
  }
}

// If change data was already set before our script loaded, stamp now.
const cv = document.querySelector('gr-app')
  ?.shadowRoot?.querySelector('gr-app-element')
  ?.shadowRoot?.querySelector('gr-change-view');
if (cv?.change) onChangeData(cv.change);
