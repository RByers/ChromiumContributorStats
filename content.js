// Chromium Contributor Stats - content script (MAIN world)
// Adds reviewer role badges, owner track record signals, and incoming review load bubbles.

(() => {
  'use strict';

  const DEFAULT_OPTIONS = Object.freeze({
    theme: 'light',
    highlightMode: 'both', // background | badges | both
    enableRoleBadges: true,
    enableReadinessPanel: true,
    enableContributorTrackRecord: true,
    enableBlockerWarnings: true,
  });

  const THEME_PRESETS = Object.freeze({
    light: {
      committerBg: '#e6f4ea',
      badgeText: '#ffffff',
      badgeOwnerBg: '#5f6368',
      badgeCqBg: '#137333',
      badgeCrBg: '#1967d2',
      panelBg: '#ffffff',
      panelBorder: '#d2e3fc',
      panelText: '#202124',
      panelSubtle: '#5f6368',
      warningBg: '#fce8e6',
      warningBorder: '#f28b82',
      warningText: '#a50e0e',
    },
    dark: {
      committerBg: '#1f3a2f',
      badgeText: '#ffffff',
      badgeOwnerBg: '#9aa0a6',
      badgeCqBg: '#34a853',
      badgeCrBg: '#8ab4f8',
      panelBg: '#202124',
      panelBorder: '#3c4043',
      panelText: '#e8eaed',
      panelSubtle: '#9aa0a6',
      warningBg: '#3c1f1f',
      warningBorder: '#f28b82',
      warningText: '#f6c7c3',
    },
    highContrast: {
      committerBg: '#000000',
      badgeText: '#000000',
      badgeOwnerBg: '#ffffff',
      badgeCqBg: '#00ff7f',
      badgeCrBg: '#00d4ff',
      panelBg: '#000000',
      panelBorder: '#ffffff',
      panelText: '#ffffff',
      panelSubtle: '#d9d9d9',
      warningBg: '#220000',
      warningBorder: '#ff4040',
      warningText: '#ffb3b3',
    },
  });

  const CHIP_STYLE = `
    :host {
      --ccs-committer-bg: #e6f4ea;
      --ccs-badge-text: #ffffff;
      --ccs-badge-owner-bg: #5f6368;
      --ccs-badge-cq-bg: #137333;
      --ccs-badge-cr-bg: #1967d2;
    }

    :host([data-ccs-highlight-mode="background"][data-ccs-committer]) .container,
    :host([data-ccs-highlight-mode="both"][data-ccs-committer]) .container {
      background: var(--ccs-committer-bg) !important;
    }

    .ccs-badges {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: 6px;
      vertical-align: middle;
      flex-wrap: wrap;
    }

    .ccs-badge {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 1px 5px;
      font-size: 10px;
      font-weight: 600;
      line-height: 1.3;
      color: var(--ccs-badge-text);
      white-space: nowrap;
    }

    .ccs-badge[data-kind="owner"] {
      background: var(--ccs-badge-owner-bg);
    }

    .ccs-badge[data-kind="cq2"] {
      background: var(--ccs-badge-cq-bg);
    }

    .ccs-badge[data-kind="cr2"] {
      background: var(--ccs-badge-cr-bg);
    }
  `;

  const INCOMING_BUBBLE_STYLE = `
    .ccs-incoming-bubble {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-width: 16px;
      height: 16px;
      margin-left: 6px;
      padding: 0 4px;
      border-radius: 999px;
      border: 1px solid #a8c7fa;
      background: #e8f0fe;
      color: #174ea6;
      font-size: 10px;
      font-weight: 700;
      line-height: 1;
      vertical-align: middle;
      white-space: nowrap;
    }

    .ccs-incoming-bubble[data-level="low"] {
      border-color: #8bc79d;
      background: #edf8ef;
      color: #0b5f26;
    }

    .ccs-incoming-bubble[data-level="medium"] {
      border-color: #f9ab00;
      background: #fef7e0;
      color: #7a4b00;
    }

    .ccs-incoming-bubble[data-level="high"] {
      border-color: #f28b82;
      background: #fce8e6;
      color: #a50e0e;
    }

    .ccs-incoming-bubble[data-level="loading"] {
      border-color: #c8c8c8;
      background: #f1f3f4;
      color: #5f6368;
    }
  `;

  const PANEL_STYLE = `
    #ccs-readiness-panel {
      --ccs-panel-bg: #ffffff;
      --ccs-panel-border: #d2e3fc;
      --ccs-panel-text: #202124;
      --ccs-panel-subtle: #5f6368;
      --ccs-warning-bg: #fce8e6;
      --ccs-warning-border: #f28b82;
      --ccs-warning-text: #a50e0e;

      margin: 8px 12px;
      padding: 10px 12px;
      border: 1px solid var(--ccs-panel-border);
      border-radius: 10px;
      background: var(--ccs-panel-bg);
      box-shadow: 0 1px 3px rgba(60, 64, 67, 0.12);
      color: var(--ccs-panel-text);
      font-size: 12px;
      line-height: 1.45;
    }

    #ccs-readiness-panel[data-ccs-has-blockers] {
      border-color: var(--ccs-warning-border);
    }

    #ccs-readiness-panel .ccs-title-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    #ccs-readiness-panel .ccs-title {
      font-size: 13px;
      font-weight: 600;
    }

    #ccs-readiness-panel .ccs-sample-note {
      color: var(--ccs-panel-subtle);
      font-size: 11px;
    }

    #ccs-readiness-panel .ccs-action {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      border: 1px solid var(--ccs-panel-border);
      border-radius: 10px;
      padding: 7px 9px;
      background: linear-gradient(180deg, #f8fbff, #f1f6ff);
      margin-bottom: 8px;
    }

    #ccs-readiness-panel .ccs-action[data-level="high"] {
      border-color: #d93025;
      background: rgba(217, 48, 37, 0.08);
    }

    #ccs-readiness-panel .ccs-action[data-level="medium"] {
      border-color: #b06000;
      background: rgba(176, 96, 0, 0.08);
    }

    #ccs-readiness-panel .ccs-action[data-level="low"] {
      border-color: #137333;
      background: rgba(19, 115, 51, 0.08);
    }

    #ccs-readiness-panel .ccs-action-text {
      font-size: 12px;
      font-weight: 600;
      line-height: 1.4;
      min-width: 0;
    }

    #ccs-readiness-panel .ccs-metrics {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }

    #ccs-readiness-panel .ccs-metric {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: 1px solid var(--ccs-panel-border);
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 11px;
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.95), rgba(246, 249, 255, 0.95));
      box-shadow: 0 1px 1px rgba(32, 33, 36, 0.08);
      transition: transform 120ms ease, box-shadow 120ms ease;
    }

    #ccs-readiness-panel .ccs-metric:hover {
      transform: translateY(-1px);
      box-shadow: 0 2px 4px rgba(32, 33, 36, 0.14);
    }

    #ccs-readiness-panel .ccs-metric[data-tone="neutral"] {
      border-color: #ccd8ea;
      background: linear-gradient(180deg, rgba(251, 253, 255, 0.98), rgba(245, 249, 255, 0.98));
    }

    #ccs-readiness-panel .ccs-metric[data-level="high"]:not([data-tone]),
    #ccs-readiness-panel .ccs-metric[data-level="high"][data-tone="risk"] {
      border-color: #d93025;
      background: rgba(217, 48, 37, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-level="medium"]:not([data-tone]),
    #ccs-readiness-panel .ccs-metric[data-level="medium"][data-tone="risk"] {
      border-color: #b06000;
      background: rgba(176, 96, 0, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-level="low"]:not([data-tone]),
    #ccs-readiness-panel .ccs-metric[data-level="low"][data-tone="risk"] {
      border-color: #137333;
      background: rgba(19, 115, 51, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-level="high"][data-tone="trust"] {
      border-color: #137333;
      background: rgba(19, 115, 51, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-level="medium"][data-tone="trust"] {
      border-color: #b06000;
      background: rgba(176, 96, 0, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-level="low"][data-tone="trust"] {
      border-color: #d93025;
      background: rgba(217, 48, 37, 0.1);
    }

    #ccs-readiness-panel .ccs-metric[data-tone="risk"][data-level="high"] .ccs-metric-value {
      color: #b3261e;
    }

    #ccs-readiness-panel .ccs-metric[data-tone="risk"][data-level="medium"] .ccs-metric-value {
      color: #7a4b00;
    }

    #ccs-readiness-panel .ccs-metric[data-tone="risk"][data-level="low"] .ccs-metric-value {
      color: #0b5f26;
    }

    #ccs-readiness-panel .ccs-metric[data-tone="trust"][data-level="high"] .ccs-metric-value {
      color: #0b5f26;
    }

    #ccs-readiness-panel .ccs-metric[data-tone="trust"][data-level="medium"] .ccs-metric-value {
      color: #7a4b00;
    }

    #ccs-readiness-panel .ccs-metric[data-tone="trust"][data-level="low"] .ccs-metric-value {
      color: #b3261e;
    }

    #ccs-readiness-panel .ccs-metric-key {
      color: var(--ccs-panel-subtle);
      text-transform: uppercase;
      letter-spacing: 0.02em;
      font-size: 10px;
      font-weight: 600;
    }

    #ccs-readiness-panel .ccs-metric-key::after {
      content: ':';
      opacity: 0.55;
      margin-left: 1px;
    }

    #ccs-readiness-panel .ccs-metric-value {
      font-weight: 700;
      color: var(--ccs-panel-text);
    }

    #ccs-readiness-panel .ccs-track {
      border-top: 1px solid var(--ccs-panel-border);
      padding-top: 8px;
      margin-top: 2px;
    }

    #ccs-readiness-panel .ccs-track-head {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-bottom: 4px;
    }

    #ccs-readiness-panel .ccs-track-title {
      font-weight: 600;
    }

    #ccs-readiness-panel .ccs-track-summary {
      margin: 0 0 4px;
    }

    #ccs-readiness-panel .ccs-track-signals {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 4px;
    }

    #ccs-readiness-panel .ccs-signal {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-radius: 999px;
      border: 1px solid #d7dfec;
      background: #f6f9ff;
      padding: 2px 8px;
      font-size: 11px;
      color: #4c535b;
      box-shadow: 0 1px 1px rgba(32, 33, 36, 0.06);
      transition: transform 120ms ease, box-shadow 120ms ease;
    }

    #ccs-readiness-panel .ccs-signal:hover {
      transform: translateY(-1px);
      box-shadow: 0 2px 3px rgba(32, 33, 36, 0.12);
    }

    #ccs-readiness-panel .ccs-signal::before {
      content: '';
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: #9aa0a6;
      flex: none;
    }

    #ccs-readiness-panel .ccs-signal[data-kind="reason"] {
      border-color: #f0c275;
      background: #fff6e8;
      color: #7a4b00;
    }

    #ccs-readiness-panel .ccs-signal[data-kind="reason"]::before {
      background: #b06000;
    }

    #ccs-readiness-panel .ccs-signal[data-kind="reason-good"] {
      border-color: #8bc79d;
      background: #edf8ef;
      color: #0b5f26;
    }

    #ccs-readiness-panel .ccs-signal[data-kind="reason-good"]::before {
      background: #137333;
    }

    #ccs-readiness-panel .ccs-track-message {
      color: var(--ccs-panel-subtle);
      margin: 0;
    }

    #ccs-readiness-panel .ccs-warnings {
      margin-top: 8px;
      padding: 7px 8px;
      border: 1px solid var(--ccs-warning-border);
      border-radius: 6px;
      background: var(--ccs-warning-bg);
      color: var(--ccs-warning-text);
    }

    #ccs-readiness-panel .ccs-warning-title {
      font-weight: 600;
      margin-bottom: 3px;
    }

    #ccs-readiness-panel .ccs-warnings ul {
      margin: 0;
      padding-left: 18px;
    }

    #ccs-readiness-panel .ccs-warnings li {
      margin: 2px 0;
    }
  `;

  const OWNER_TRACK_SAMPLE_SIZE = 20;
  const OWNER_TRACK_CACHE_TTL_MS = 10 * 60 * 1000;
  const OWNER_TRACK_ERROR_TTL_MS = 60 * 1000;

  const INCOMING_REVIEW_CACHE_TTL_MS = 5 * 60 * 1000;
  const INCOMING_REVIEW_ERROR_TTL_MS = 60 * 1000;
  const INCOMING_REVIEW_PAGE_SIZE = 100;
  const INCOMING_REVIEW_MAX_PAGES = 5;
  const INCOMING_REVIEW_FETCH_CONCURRENCY = 4;
  const INCOMING_REVIEW_MEDIUM = 8;
  const INCOMING_REVIEW_HIGH = 20;

  const ownerTrackCache = new Map();
  const ownerTrackInflight = new Map();
  const ownerHistoryCache = new Map();
  const ownerHistoryInflight = new Map();
  const currentAreaCache = new Map();
  const currentAreaInflight = new Map();
  const changeTriageCache = new Map();
  const changeTriageInflight = new Map();
  const incomingReviewCache = new Map();
  const incomingReviewInflight = new Map();
  const incomingReviewQueued = new Set();
  const incomingReviewQueue = [];

  let incomingReviewActive = 0;

  const REVIEW_COST_FILE_MEDIUM = 20;
  const REVIEW_COST_FILE_HIGH = 50;
  const REVIEW_COST_CHURN_MEDIUM = 1000;
  const REVIEW_COST_CHURN_HIGH = 3000;

  let options = { ...DEFAULT_OPTIONS };
  let currentChange = null;
  let currentChangeView = null;
  let currentContext = null;

  let applyToken = 0;
  let restampTimer = null;
  let rootObservers = [];
  let suppressObserverUntil = 0;

  function getThemeProfile() {
    return THEME_PRESETS[options.theme] || THEME_PRESETS.light;
  }

  function findChangeView() {
    return document.querySelector('gr-app')
      ?.shadowRoot?.querySelector('gr-app-element')
      ?.shadowRoot?.querySelector('gr-change-view') || null;
  }

  function installChangeHook() {
    const ctor = customElements.get('gr-change-view');
    if (!ctor) return false;

    const proto = ctor.prototype;
    if (proto.__ccsHookInstalled) return true;

    const ownDesc = Object.getOwnPropertyDescriptor(proto, 'change');
    let desc = ownDesc;
    if (!desc) {
      let scan = Object.getPrototypeOf(proto);
      while (scan && !desc) {
        desc = Object.getOwnPropertyDescriptor(scan, 'change');
        scan = Object.getPrototypeOf(scan);
      }
    }

    if (!desc || typeof desc.set !== 'function') return false;

    Object.defineProperty(proto, 'change', {
      get: desc.get,
      set: function setChange(val) {
        desc.set.call(this, val);
        onChangeData(val, this);
      },
      configurable: true,
      enumerable: desc.enumerable,
    });

    proto.__ccsHookInstalled = true;
    return true;
  }

  function onChangeData(change, changeViewHint) {
    if (!change) return;
    currentChange = change;
    if (changeViewHint) currentChangeView = changeViewHint;
    scheduleApply(change, changeViewHint);
  }

  function scheduleApply(change, changeViewHint) {
    if (!change) return;

    currentChange = change;
    if (changeViewHint) currentChangeView = changeViewHint;

    const token = ++applyToken;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (token !== applyToken) return;
        applyChange(change, changeViewHint);
      });
    });
  }

  function applyChange(change, changeViewHint) {
    const view = changeViewHint || currentChangeView || findChangeView();
    if (!view) return;

    currentChangeView = view;
    currentContext = buildContext(change);

    suppressObserverUntil = Date.now() + 160;
    stampAllChips(currentContext, view);
    renderReadinessPanel(currentContext, view);
    ensureOwnerTrackRecord(currentContext, view);
    ensureMutationObservers(view);
  }

  function toAccountId(raw) {
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }

  function parseAttentionIds(attentionSet) {
    const ids = new Set();
    if (!attentionSet || typeof attentionSet !== 'object') return ids;

    for (const [key, value] of Object.entries(attentionSet)) {
      const fromKey = toAccountId(key);
      if (fromKey != null) ids.add(fromKey);

      const fromValue = toAccountId(value?._account_id ?? value?.account?._account_id);
      if (fromValue != null) ids.add(fromValue);
    }

    return ids;
  }

  function parseReviewerIds(reviewers) {
    const ids = new Set();
    if (!reviewers || typeof reviewers !== 'object') return ids;

    const groups = Array.isArray(reviewers) ? [reviewers] : Object.values(reviewers);
    for (const group of groups) {
      if (!Array.isArray(group)) continue;
      for (const account of group) {
        const id = toAccountId(account?._account_id);
        if (id != null) ids.add(id);
      }
    }

    return ids;
  }

  function parseGerritDate(raw) {
    if (!raw) return null;

    if (raw instanceof Date) {
      return Number.isNaN(raw.getTime()) ? null : raw;
    }

    const text = String(raw).trim();
    if (!text) return null;

    let normalized = text.replace(' ', 'T');
    normalized = normalized.replace(/\.(\d{3})\d+/, '.$1');

    if (!/[zZ]$/.test(normalized) && !/[+-]\d{2}:?\d{2}$/.test(normalized)) {
      normalized += 'Z';
    }

    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) return parsed;

    const fallback = new Date(text);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }

  function parseGerritJson(text) {
    if (typeof text !== 'string') {
      throw new Error('Unexpected Gerrit response');
    }

    const clean = text.startsWith(")]}'") ? text.replace(/^\)\]\}'\n?/, '') : text;
    return JSON.parse(clean);
  }

  async function fetchGerritJson(path) {
    const response = await fetch(path, {
      credentials: 'include',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Gerrit API ${response.status}`);
    }

    const body = await response.text();
    return parseGerritJson(body);
  }

  function hasNegativeVote(change, labelName, threshold) {
    const votes = change?.labels?.[labelName]?.all;
    if (!Array.isArray(votes)) return false;
    return votes.some((vote) => typeof vote?.value === 'number' && vote.value <= threshold);
  }

  function computeTrackRecord(changes) {
    const sampleSize = changes.length;
    let merged = 0;
    let crMinus = 0;

    for (const change of changes) {
      if (change?.status === 'MERGED') merged += 1;
      if (hasNegativeVote(change, 'Code-Review', -1)) crMinus += 1;
    }

    const stats = {
      sampleSize,
      merged,
      crMinus,
    };

    if (sampleSize === 0) {
      return {
        state: 'ready',
        stats,
        summary: 'No closed CLs found for owner',
      };
    }

    return {
      state: 'ready',
      stats,
      summary: `${merged}/${sampleSize} merged, CR-1/2 on ${crMinus}/${sampleSize}`,
    };
  }

  function getCachedEntry(cache, key) {
    const entry = cache.get(key);
    if (!entry) return null;

    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return null;
    }

    return entry.data;
  }

  function getCachedIncomingReview(accountId) {
    return getCachedEntry(incomingReviewCache, accountId);
  }

  function getIncomingReviewLevel(count) {
    if (count >= INCOMING_REVIEW_HIGH) return 'high';
    if (count >= INCOMING_REVIEW_MEDIUM) return 'medium';
    return 'low';
  }

  function formatIncomingReviewCount(data) {
    const count = Math.max(0, Number(data?.count || 0));
    return data?.capped ? `${count}+` : String(count);
  }

  async function fetchIncomingReviewCount(accountId) {
    let count = 0;
    let start = 0;
    let capped = false;

    for (let page = 0; page < INCOMING_REVIEW_MAX_PAGES; page += 1) {
      const params = new URLSearchParams();
      params.set('q', `reviewer:${accountId} status:open -owner:${accountId} -is:wip`);
      params.set('n', String(INCOMING_REVIEW_PAGE_SIZE));
      if (start > 0) params.set('S', String(start));

      const rows = await fetchGerritJson(`/changes/?${params.toString()}`);
      if (!Array.isArray(rows) || rows.length === 0) {
        capped = false;
        break;
      }

      count += rows.length;
      const more = Boolean(rows[rows.length - 1]?._more_changes);
      if (!more) {
        capped = false;
        break;
      }

      capped = true;
      start += rows.length;
    }

    return {
      state: 'ready',
      count,
      capped,
    };
  }

  function pumpIncomingReviewQueue() {
    while (incomingReviewActive < INCOMING_REVIEW_FETCH_CONCURRENCY && incomingReviewQueue.length > 0) {
      const accountId = incomingReviewQueue.shift();
      incomingReviewQueued.delete(accountId);
      incomingReviewActive += 1;

      const promise = fetchIncomingReviewCount(accountId)
        .then((data) => {
          incomingReviewCache.set(accountId, {
            data,
            expiresAt: Date.now() + INCOMING_REVIEW_CACHE_TTL_MS,
          });

          return data;
        })
        .catch((err) => {
          const data = {
            state: 'error',
            count: 0,
            capped: false,
            summary: `Incoming review count unavailable: ${err?.message || 'unknown error'}`,
          };

          incomingReviewCache.set(accountId, {
            data,
            expiresAt: Date.now() + INCOMING_REVIEW_ERROR_TTL_MS,
          });

          return data;
        })
        .finally(() => {
          incomingReviewInflight.delete(accountId);
          incomingReviewActive = Math.max(0, incomingReviewActive - 1);
          if (currentChange) {
            debounceRestamp();
          }
          pumpIncomingReviewQueue();
        });

      incomingReviewInflight.set(accountId, promise);
    }
  }

  function queueIncomingReviewCount(accountId) {
    if (accountId == null) return;
    if (getCachedIncomingReview(accountId)) return;
    if (incomingReviewInflight.has(accountId)) return;
    if (incomingReviewQueued.has(accountId)) return;

    incomingReviewQueued.add(accountId);
    incomingReviewQueue.push(accountId);
    pumpIncomingReviewQueue();
  }

  function getOwnerTrackKey(change, ownerId) {
    const changeKey = String(change?._number ?? change?.id ?? 'unknown');
    return `${ownerId}:${changeKey}`;
  }

  function isMetaFilePath(path) {
    return path === '/COMMIT_MSG' || path === '/MERGE_LIST';
  }

  function extractAreasFromPaths(paths) {
    const areas = new Set();
    for (const path of paths) {
      if (!path || isMetaFilePath(path)) continue;
      const parts = path.split('/').filter(Boolean);
      if (parts.length === 0) continue;
      if (parts.length === 1) {
        areas.add(parts[0]);
      } else {
        areas.add(`${parts[0]}/${parts[1]}`);
      }
    }
    return areas;
  }

  function getCurrentRevisionFilesMap(change) {
    const revisionId = change?.current_revision;
    if (!revisionId) return null;
    return change?.revisions?.[revisionId]?.files || null;
  }

  function extractAreasFromChange(change) {
    const filesMap = getCurrentRevisionFilesMap(change);
    if (!filesMap || typeof filesMap !== 'object') return new Set();
    return extractAreasFromPaths(Object.keys(filesMap));
  }

  function hasAreaOverlap(a, b) {
    if (!a || !b || a.size === 0 || b.size === 0) return false;
    for (const area of a) {
      if (b.has(area)) return true;
    }
    return false;
  }

  function getCachedOwnerHistory(ownerId) {
    return getCachedEntry(ownerHistoryCache, ownerId);
  }

  async function fetchOwnerHistory(ownerId) {
    const params = new URLSearchParams();
    params.set('q', `owner:${ownerId} status:closed -is:wip`);
    params.set('n', String(OWNER_TRACK_SAMPLE_SIZE));
    params.append('o', 'DETAILED_LABELS');
    params.append('o', 'CURRENT_REVISION');
    params.append('o', 'CURRENT_FILES');

    const changes = await fetchGerritJson(`/changes/?${params.toString()}`);
    if (!Array.isArray(changes)) {
      throw new Error('Unexpected track record response');
    }

    return changes;
  }

  function loadOwnerHistory(ownerId) {
    const cached = getCachedOwnerHistory(ownerId);
    if (cached) return Promise.resolve(cached);

    const inflight = ownerHistoryInflight.get(ownerId);
    if (inflight) return inflight;

    const promise = fetchOwnerHistory(ownerId)
      .then((changes) => {
        ownerHistoryCache.set(ownerId, {
          data: changes,
          expiresAt: Date.now() + OWNER_TRACK_CACHE_TTL_MS,
        });
        return changes;
      })
      .finally(() => {
        ownerHistoryInflight.delete(ownerId);
      });

    ownerHistoryInflight.set(ownerId, promise);
    return promise;
  }

  function getCachedCurrentAreas(change) {
    const key = String(change?._number ?? change?.id ?? 'unknown');
    return getCachedEntry(currentAreaCache, key);
  }

  async function fetchCurrentChangeAreas(change) {
    const direct = extractAreasFromChange(change);
    if (direct.size > 0) {
      const filesMap = getCurrentRevisionFilesMap(change) || {};
      return {
        areas: direct,
        fileCount: Object.keys(filesMap).filter((path) => !isMetaFilePath(path)).length,
      };
    }

    const changeId = encodeURIComponent(String(change?._number ?? change?.id ?? ''));
    const revisionId = encodeURIComponent(String(change?.current_revision ?? 'current'));
    const files = await fetchGerritJson(`/changes/${changeId}/revisions/${revisionId}/files/`);

    if (!files || typeof files !== 'object') {
      throw new Error('Unexpected files response');
    }

    const paths = Object.keys(files);
    return {
      areas: extractAreasFromPaths(paths),
      fileCount: paths.filter((path) => !isMetaFilePath(path)).length,
    };
  }

  function loadCurrentChangeAreas(change) {
    const key = String(change?._number ?? change?.id ?? 'unknown');
    const cached = getCachedCurrentAreas(change);
    if (cached) return Promise.resolve(cached);

    const inflight = currentAreaInflight.get(key);
    if (inflight) return inflight;

    const promise = fetchCurrentChangeAreas(change)
      .then((data) => {
        currentAreaCache.set(key, {
          data,
          expiresAt: Date.now() + OWNER_TRACK_CACHE_TTL_MS,
        });
        return data;
      })
      .finally(() => {
        currentAreaInflight.delete(key);
      });

    currentAreaInflight.set(key, promise);
    return promise;
  }

  function computeDriveByRisk(historyChanges, currentProject, currentAreas) {
    const sampleSize = historyChanges.length;

    let sameProject = 0;
    let sameArea = 0;

    for (const history of historyChanges) {
      if (history?.project !== currentProject) continue;
      sameProject += 1;

      const historyAreas = extractAreasFromChange(history);
      if (currentAreas.size > 0 && hasAreaOverlap(historyAreas, currentAreas)) {
        sameArea += 1;
      }
    }

    const reasons = [];
    let label = 'Low';

    if (currentAreas.size === 0) {
      label = 'Medium';
      reasons.push('Current CL area unknown');
    } else if (sameArea === 0) {
      label = 'Medium';
      reasons.push('No prior CLs in same area');
    } else if (sameArea === 1) {
      label = 'Medium';
      reasons.push('Only one prior same-area CL');
    } else {
      reasons.push('Area familiarity found');
    }

    return {
      label,
      sameProject,
      sameArea,
      sampleSize,
      reasons,
    };
  }

  function computeReviewCost(currentComplexity) {
    const fileCount = Number(currentComplexity?.fileCount || 0);
    const churn = Number(currentComplexity?.churn || 0);

    const reasons = [];
    let score = 0;

    if (fileCount >= REVIEW_COST_FILE_HIGH) {
      score += 2;
      reasons.push(`Current diff touches ${fileCount} files`);
    } else if (fileCount >= REVIEW_COST_FILE_MEDIUM) {
      score += 1;
      reasons.push(`Current diff touches ${fileCount} files`);
    }

    if (churn >= REVIEW_COST_CHURN_HIGH) {
      score += 2;
      reasons.push(`Current diff churn ${churn} lines`);
    } else if (churn >= REVIEW_COST_CHURN_MEDIUM) {
      score += 1;
      reasons.push(`Current diff churn ${churn} lines`);
    }

    const label = score >= 3 ? 'High' : (score >= 1 ? 'Medium' : 'Low');

    if (label === 'Low') {
      reasons.push('Current diff size is manageable');
    }

    return {
      label,
      score,
      reasons,
      fileCount,
      churn,
    };
  }

  function computeTrustLevel(driveByRisk, reviewCost) {
    if (reviewCost?.label === 'High') {
      return { label: 'Low', score: -2 };
    }

    if (reviewCost?.label === 'Medium') {
      return { label: 'Medium', score: -1 };
    }

    if (driveByRisk?.label === 'Medium') {
      return { label: 'Medium', score: 0 };
    }

    return { label: 'High', score: 1 };
  }

  function computeConfidence(sampleSize) {
    if (sampleSize >= OWNER_TRACK_SAMPLE_SIZE - 2) return { label: 'High', sampleSize };
    if (sampleSize >= 10) return { label: 'Medium', sampleSize };
    return { label: 'Low', sampleSize };
  }

  function buildCurrentComplexity(change, currentAreaData) {
    const insertions = Number(change?.insertions || 0);
    const deletions = Number(change?.deletions || 0);
    const fileCount = Number(currentAreaData?.fileCount || 0);

    return {
      fileCount,
      insertions,
      deletions,
      churn: Math.max(0, insertions + deletions),
    };
  }

  function buildOwnerTrack(change, historyChanges, currentAreaData) {
    const track = computeTrackRecord(historyChanges);
    if (track.state !== 'ready') return track;

    const stats = track.stats || {};
    const complexity = buildCurrentComplexity(change, currentAreaData);
    const driveBy = computeDriveByRisk(historyChanges, change?.project, currentAreaData?.areas || new Set());
    const reviewCost = computeReviewCost(complexity);
    const trust = computeTrustLevel(driveBy, reviewCost);
    const confidence = computeConfidence(stats.sampleSize ?? 0);

    const reasons = [
      ...(driveBy.label === 'Medium' ? driveBy.reasons : []),
      ...(reviewCost.reasons || []),
    ];

    if (reasons.length === 0) {
      reasons.push('No major risk signal in sample');
    }

    return {
      ...track,
      driveBy,
      reviewCost,
      trust,
      confidence,
      complexity,
      reasons: reasons.slice(0, 4),
      currentAreaCount: currentAreaData?.areas?.size ?? 0,
      currentFileCount: currentAreaData?.fileCount ?? 0,
    };
  }

  function getCachedOwnerTrack(ownerTrackKey) {
    return getCachedEntry(ownerTrackCache, ownerTrackKey);
  }

  function loadOwnerTrack(change, ownerId, ownerTrackKey) {
    const cached = getCachedOwnerTrack(ownerTrackKey);
    if (cached) return Promise.resolve(cached);

    const inflight = ownerTrackInflight.get(ownerTrackKey);
    if (inflight) return inflight;

    const promise = Promise.all([
      loadOwnerHistory(ownerId),
      loadCurrentChangeAreas(change),
    ])
      .then(([historyChanges, currentAreaData]) => {
        const data = buildOwnerTrack(change, historyChanges, currentAreaData);
        ownerTrackCache.set(ownerTrackKey, {
          data,
          expiresAt: Date.now() + OWNER_TRACK_CACHE_TTL_MS,
        });
        return data;
      })
      .catch((err) => {
        const data = {
          state: 'error',
          summary: 'Track record unavailable',
          details: err?.message || 'Unknown error',
        };

        ownerTrackCache.set(ownerTrackKey, {
          data,
          expiresAt: Date.now() + OWNER_TRACK_ERROR_TTL_MS,
        });

        return data;
      })
      .finally(() => {
        ownerTrackInflight.delete(ownerTrackKey);
      });

    ownerTrackInflight.set(ownerTrackKey, promise);
    return promise;
  }

  function ensureOwnerTrackRecord(context, changeView) {
    if (!options.enableContributorTrackRecord) return;
    if (context?.ownerId == null) return;

    const current = context.ownerTrack;
    if (current && (current.state === 'ready' || current.state === 'error')) return;

    const ownerTrackKey = context.ownerTrackKey || getOwnerTrackKey(context.change, context.ownerId);
    loadOwnerTrack(context.change, context.ownerId, ownerTrackKey).then((data) => {
      if (!currentContext || currentContext.ownerTrackKey !== ownerTrackKey) return;
      currentContext.ownerTrack = data;
      renderReadinessPanel(currentContext, changeView || currentChangeView);
    });
  }

  function getChangeTriageKey(change) {
    const changeKey = String(change?._number ?? change?.id ?? 'unknown');
    return `triage:${changeKey}`;
  }

  function getCachedChangeTriage(changeTriageKey) {
    return getCachedEntry(changeTriageCache, changeTriageKey);
  }

  function buildSubmitRequirementSummary(submitRequirements) {
    const blocked = [];
    for (const sr of submitRequirements || []) {
      const status = String(sr?.status || '');
      if (!status) continue;
      if (status === 'SATISFIED' || status === 'NOT_APPLICABLE') continue;
      blocked.push(sr?.name || 'unknown');
    }
    return blocked;
  }

  async function fetchChangeTriage(change) {
    const changeRef = encodeURIComponent(String(change?._number ?? change?.id ?? ''));
    const revisionRef = encodeURIComponent(String(change?.current_revision ?? 'current'));

    const query = new URLSearchParams();
    query.set('q', `change:${String(change?._number ?? change?.id ?? '')}`);
    query.set('n', '1');
    query.append('o', 'SUBMIT_REQUIREMENTS');
    query.append('o', 'CHECK');

    const [queryRows, mergeableInfo, submittedTogetherInfo, relatedInfo] = await Promise.all([
      fetchGerritJson(`/changes/?${query.toString()}`),
      fetchGerritJson(`/changes/${changeRef}/revisions/${revisionRef}/mergeable`).catch(() => null),
      fetchGerritJson(`/changes/${changeRef}/submitted_together`).catch(() => null),
      fetchGerritJson(`/changes/${changeRef}/revisions/${revisionRef}/related`).catch(() => null),
    ]);

    const detail = Array.isArray(queryRows) && queryRows.length > 0 ? queryRows[0] : {};

    const submitRequirements = detail?.submit_requirements || [];
    const blockedSubmitRequirements = buildSubmitRequirementSummary(submitRequirements);

    const problems = Array.isArray(detail?.problems) ? detail.problems : [];
    const unresolvedCount = Number(change?.unresolved_comment_count ?? detail?.unresolved_comment_count ?? 0);

    const crMinus2 = hasNegativeVote(change, 'Code-Review', -2);
    const cqMinus1 = hasNegativeVote(change, 'Commit-Queue', -1);

    const mergeable = typeof mergeableInfo?.mergeable === 'boolean' ? mergeableInfo.mergeable : null;

    const submittedTogetherCount = Array.isArray(submittedTogetherInfo?.changes)
      ? submittedTogetherInfo.changes.length
      : 1;

    let relatedOpenCount = 0;
    if (Array.isArray(relatedInfo?.changes)) {
      relatedOpenCount = relatedInfo.changes.filter((entry) => entry?.status === 'NEW').length;
    }

    const critical = [];
    if (blockedSubmitRequirements.length > 0) {
      critical.push(`Unsatisfied submit requirements: ${blockedSubmitRequirements.slice(0, 3).join(', ')}`);
    }
    if (crMinus2) critical.push('Code-Review -2 present');
    if (cqMinus1) critical.push('Commit-Queue -1 present');
    if (problems.length > 0) critical.push(`Consistency check problems: ${problems.length}`);
    if (mergeable === false) critical.push('Revision is not mergeable');
    if (change?.contains_git_conflicts || detail?.contains_git_conflicts) {
      critical.push('Change contains git conflict markers');
    }

    const caution = [];
    if (unresolvedCount > 0) caution.push(`${unresolvedCount} unresolved comments`);
    if (submittedTogetherCount > 1) caution.push(`Part of submission stack (${submittedTogetherCount} changes)`);
    if (relatedOpenCount > 1) caution.push(`Related open changes (${relatedOpenCount})`);

    const lane = critical.length > 0 ? 'high' : (caution.length > 0 ? 'medium' : 'low');

    return {
      state: 'ready',
      lane,
      critical,
      caution,
      blockedSubmitRequirements,
      unresolvedCount,
      mergeable,
      submittedTogetherCount,
      relatedOpenCount,
      problemsCount: problems.length,
    };
  }

  function loadChangeTriage(change, changeTriageKey) {
    const cached = getCachedChangeTriage(changeTriageKey);
    if (cached) return Promise.resolve(cached);

    const inflight = changeTriageInflight.get(changeTriageKey);
    if (inflight) return inflight;

    const promise = fetchChangeTriage(change)
      .then((data) => {
        changeTriageCache.set(changeTriageKey, {
          data,
          expiresAt: Date.now() + OWNER_TRACK_CACHE_TTL_MS,
        });
        return data;
      })
      .catch((err) => {
        const data = {
          state: 'error',
          lane: 'medium',
          critical: [],
          caution: [],
          summary: `Triage signals unavailable: ${err?.message || 'unknown error'}`,
        };

        changeTriageCache.set(changeTriageKey, {
          data,
          expiresAt: Date.now() + OWNER_TRACK_ERROR_TTL_MS,
        });

        return data;
      })
      .finally(() => {
        changeTriageInflight.delete(changeTriageKey);
      });

    changeTriageInflight.set(changeTriageKey, promise);
    return promise;
  }

  function ensureChangeTriage(context, changeView) {
    const changeTriageKey = context.changeTriageKey || getChangeTriageKey(context.change);
    const current = context.changeTriage;
    if (current && (current.state === 'ready' || current.state === 'error')) return;

    loadChangeTriage(context.change, changeTriageKey).then((data) => {
      if (!currentContext || currentContext.changeTriageKey !== changeTriageKey) return;
      currentContext.changeTriage = data;
      renderReadinessPanel(currentContext, changeView || currentChangeView);
    });
  }

  function formatAge(date) {
    if (!date) return 'unknown';

    const diffMs = Date.now() - date.getTime();
    if (!Number.isFinite(diffMs)) return 'unknown';

    const seconds = Math.max(0, Math.floor(diffMs / 1000));
    if (seconds < 60) return `${seconds}s ago`;

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days < 14) return `${days}d ago`;

    const weeks = Math.floor(days / 7);
    return `${weeks}w ago`;
  }

  function buildLabelMap(entries) {
    const map = new Map();
    if (!Array.isArray(entries)) return map;

    for (const entry of entries) {
      const id = toAccountId(entry?._account_id);
      if (id != null) map.set(id, entry);
    }

    return map;
  }

  function buildRequiredLabelStatus(labels) {
    const statuses = [];
    for (const [name, label] of Object.entries(labels || {})) {
      if (!label || typeof label !== 'object') continue;
      if (label.optional === true) continue;

      const votes = Array.isArray(label.all) ? label.all : [];
      let maxVote = null;
      let minVote = null;
      for (const vote of votes) {
        if (typeof vote?.value !== 'number') continue;
        maxVote = maxVote == null ? vote.value : Math.max(maxVote, vote.value);
        minVote = minVote == null ? vote.value : Math.min(minVote, vote.value);
      }

      statuses.push({
        name,
        approved: Boolean(label.approved),
        rejected: Boolean(label.rejected),
        satisfied: Boolean(label.approved),
        maxVote,
        minVote,
      });
    }

    statuses.sort((a, b) => a.name.localeCompare(b.name));
    return statuses;
  }

  function buildContext(change) {
    const labels = change?.labels && typeof change.labels === 'object' ? change.labels : {};
    const cqById = buildLabelMap(labels['Commit-Queue']?.all);
    const crById = buildLabelMap(labels['Code-Review']?.all);

    const ownerId = toAccountId(change?.owner?._account_id);
    const attentionIds = parseAttentionIds(change?.attention_set);
    const reviewerIds = parseReviewerIds(change?.reviewers);

    const committerReviewerIds = new Set();
    for (const reviewerId of reviewerIds) {
      const max = cqById.get(reviewerId)?.permitted_voting_range?.max ?? 0;
      if (max >= 2) committerReviewerIds.add(reviewerId);
    }

    let attentionCommitterCount = 0;
    for (const id of attentionIds) {
      const max = cqById.get(id)?.permitted_voting_range?.max ?? 0;
      if (max >= 2) attentionCommitterCount += 1;
    }

    const requiredLabels = buildRequiredLabelStatus(labels);
    const updatedDate = parseGerritDate(change?.updated);

    const authorIsCommitter = ownerId != null && (cqById.get(ownerId)?.permitted_voting_range?.max ?? 0) >= 2;

    let ownerTrack = null;
    let ownerTrackKey = null;
    if (ownerId != null) {
      ownerTrackKey = getOwnerTrackKey(change, ownerId);
      ownerTrack = getCachedOwnerTrack(ownerTrackKey) || {
        state: 'loading',
        summary: `Loading owner quality signals (last ${OWNER_TRACK_SAMPLE_SIZE} closed CLs)...`,
      };
    }

    const changeTriageKey = getChangeTriageKey(change);
    const changeTriage = getCachedChangeTriage(changeTriageKey) || {
      state: 'loading',
      lane: 'medium',
      summary: 'Loading change triage signals...',
      critical: [],
      caution: [],
    };

    return {
      change,
      labels,
      ownerId,
      ownerTrackKey,
      changeTriageKey,
      cqById,
      crById,
      attentionIds,
      reviewerIds,
      committerReviewerIds,
      attentionCommitterCount,
      requiredLabels,
      updatedAge: formatAge(updatedDate),
      authorIsCommitter,
      ownerTrack,
      changeTriage,
    };
  }

  function deriveChipInfo(accountId, context) {
    const cqEntry = context.cqById.get(accountId);
    const crEntry = context.crById.get(accountId);

    const cqMax = cqEntry?.permitted_voting_range?.max ?? 0;
    const crMax = crEntry?.permitted_voting_range?.max ?? 0;

    return {
      accountId,
      isCommitter: cqMax >= 2,
      canCr2: crMax >= 2,
      isOwner: context.ownerId === accountId,
    };
  }

  function findAccountIdFromObject(value) {
    if (!value || typeof value !== 'object') return null;

    return toAccountId(
      value?._account_id
      || value?._accountId
      || value?.account?._account_id
      || value?.account?._accountId
      || value?.id
    );
  }

  function findAccountId(host) {
    const directCandidates = [
      host?.account,
      host?._account,
      host?.suggestion,
      host?.item,
      host?.candidate,
      host?.accountInfo,
      host?.__data?.account,
      host?.__data?.item,
      host?.__data?.suggestion,
    ];

    for (const candidate of directCandidates) {
      const id = findAccountIdFromObject(candidate);
      if (id != null) return id;
    }

    const attrCandidates = [
      host?.accountId,
      host?.dataset?.accountId,
      host?.getAttribute?.('data-account-id'),
      host?.getAttribute?.('account-id'),
    ];

    for (const candidate of attrCandidates) {
      const id = toAccountId(candidate);
      if (id != null) return id;
    }

    const nestedRoot = host?.shadowRoot || host;
    const nested = nestedRoot?.querySelector?.(
      '[data-account-id], [account-id], gr-account-label, gr-account-entry, gr-account-chip'
    );

    if (nested && nested !== host) {
      const nestedId = toAccountId(
        nested?.account?._account_id
        || nested?._account?._account_id
        || nested?.accountId
        || nested?.dataset?.accountId
        || nested?.getAttribute?.('data-account-id')
        || nested?.getAttribute?.('account-id')
      );

      if (nestedId != null) return nestedId;
    }

    return null;
  }

  function collectStampRoots(changeView) {
    const roots = [];
    const seen = new Set();

    const pushRoot = (root) => {
      if (!root || seen.has(root)) return;
      seen.add(root);
      roots.push(root);
    };

    pushRoot(document);

    const app = document.querySelector('gr-app');
    pushRoot(app?.shadowRoot);

    const appElement = app?.shadowRoot?.querySelector('gr-app-element');
    pushRoot(appElement?.shadowRoot);

    pushRoot(changeView?.shadowRoot);

    const selectors = [
      'gr-change-info',
      'gr-change-metadata',
      'gr-reviewer-list',
      'gr-change-summary',
      'gr-messages-list',
      'gr-message',
      'gr-thread-list',
      'gr-comment-thread',
      'gr-endpoint-decorator',
      'gr-account-list',
      'gr-account-entry',
      'gr-account-label',
      'gr-reviewers',
      'gr-reply-dialog',
      'gr-autocomplete',
      'gr-dialog',
    ];

    for (let i = 0; i < roots.length; i += 1) {
      const root = roots[i];
      if (!root?.querySelectorAll) continue;

      for (const selector of selectors) {
        const hosts = root.querySelectorAll(selector);
        for (const host of hosts) {
          if (host.shadowRoot) {
            pushRoot(host.shadowRoot);
          }
        }
      }
    }

    return roots;
  }

  function collectChipsFromRoots(roots) {
    const chips = [];
    const seen = new Set();

    for (const root of roots) {
      if (!root?.querySelectorAll) continue;
      for (const chip of root.querySelectorAll('gr-account-chip')) {
        if (seen.has(chip)) continue;
        seen.add(chip);
        chips.push(chip);
      }
    }

    return chips;
  }

  function collectChipsDeep(rootNode) {
    const chips = [];
    const seen = new Set();

    const walk = (root) => {
      if (!root?.querySelectorAll) return;

      for (const chip of root.querySelectorAll('gr-account-chip')) {
        if (seen.has(chip)) continue;
        seen.add(chip);
        chips.push(chip);
      }

      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
      }
    };

    walk(rootNode);
    return chips;
  }

  function ensureChipStyle(shadowRoot) {
    if (!shadowRoot) return;
    if (shadowRoot.querySelector('style[data-ccs-chip-style]')) return;

    const style = document.createElement('style');
    style.setAttribute('data-ccs-chip-style', 'true');
    style.textContent = CHIP_STYLE;
    shadowRoot.appendChild(style);
  }

  function ensureIncomingBubbleStyle(shadowRoot) {
    if (!shadowRoot) return;
    if (shadowRoot.querySelector('style[data-ccs-incoming-style]')) return;

    const style = document.createElement('style');
    style.setAttribute('data-ccs-incoming-style', 'true');
    style.textContent = INCOMING_BUBBLE_STYLE;
    shadowRoot.appendChild(style);
  }

  function findAccountContainer(root) {
    if (!root) return null;

    return root.querySelector('.container')
      || root.querySelector('#container')
      || root.querySelector('.name')?.parentElement
      || root.querySelector('[part="name"]')?.parentElement
      || root;
  }

  function ensureIncomingBubble(root) {
    const container = findAccountContainer(root);
    if (!container) return null;

    let bubble = root.querySelector('.ccs-incoming-bubble');
    if (!bubble) {
      bubble = document.createElement('span');
      bubble.className = 'ccs-incoming-bubble';
      bubble.setAttribute('part', 'ccs-incoming-bubble');
    }

    const badges = root.querySelector('.ccs-badges');
    if (badges && badges.parentNode === container) {
      if (bubble.parentNode !== container || bubble.nextSibling !== badges) {
        container.insertBefore(bubble, badges);
      }
    } else if (bubble.parentNode !== container) {
      container.appendChild(bubble);
    }

    return bubble;
  }

  function removeIncomingBubble(root) {
    const bubble = root?.querySelector?.('.ccs-incoming-bubble');
    if (bubble) bubble.remove();
  }

  function cleanupNonChipIncomingBubbles(roots) {
    for (const root of roots || []) {
      if (!root?.querySelectorAll) continue;
      const host = root.host;
      if (host?.localName === 'gr-account-chip') continue;

      for (const bubble of root.querySelectorAll('.ccs-incoming-bubble')) {
        bubble.remove();
      }
    }

    for (const bubble of document.querySelectorAll('.ccs-incoming-bubble')) {
      if (!bubble.closest('gr-account-chip')) {
        bubble.remove();
      }
    }
  }

  function updateIncomingBubble(host, accountId, shouldShow) {
    if (!host || host.localName !== 'gr-account-chip') {
      removeIncomingBubble(host?.shadowRoot || host);
      return;
    }

    const root = host.shadowRoot;
    if (!root?.querySelector) return;

    if (!shouldShow) {
      removeIncomingBubble(root);
      return;
    }

    ensureIncomingBubbleStyle(root);

    const state = getCachedIncomingReview(accountId);
    const bubble = ensureIncomingBubble(root);
    if (!bubble) return;

    if (!state) {
      bubble.textContent = '...';
      bubble.setAttribute('data-level', 'loading');
      bubble.title = 'Loading incoming reviews...';
      bubble.setAttribute('aria-label', 'Incoming reviews loading');
      queueIncomingReviewCount(accountId);
      return;
    }

    if (state.state !== 'ready') {
      bubble.textContent = '?';
      bubble.setAttribute('data-level', 'loading');
      bubble.title = state.summary || 'Incoming reviews unavailable';
      bubble.setAttribute('aria-label', 'Incoming reviews unavailable');
      return;
    }

    const count = Math.max(0, Number(state.count || 0));
    if (count === 0) {
      removeIncomingBubble(root);
      return;
    }

    const text = formatIncomingReviewCount(state);
    const level = getIncomingReviewLevel(count);

    bubble.textContent = text;
    bubble.setAttribute('data-level', level);
    bubble.title = `Incoming reviews: ${text}`;
    bubble.setAttribute('aria-label', `Incoming reviews ${text}`);
  }

  function applyThemeToChip(chip) {
    const profile = getThemeProfile();
    chip.style.setProperty('--ccs-committer-bg', profile.committerBg);
    chip.style.setProperty('--ccs-badge-text', profile.badgeText);
    chip.style.setProperty('--ccs-badge-owner-bg', profile.badgeOwnerBg);
    chip.style.setProperty('--ccs-badge-cq-bg', profile.badgeCqBg);
    chip.style.setProperty('--ccs-badge-cr-bg', profile.badgeCrBg);
  }

  function ensureBadgeContainer(shadowRoot) {
    if (!shadowRoot) return null;

    let container = shadowRoot.querySelector('.container');
    if (!container) {
      container = shadowRoot;
    }

    let badges = shadowRoot.querySelector('.ccs-badges');
    if (!badges) {
      badges = document.createElement('span');
      badges.className = 'ccs-badges';
      badges.setAttribute('part', 'ccs-badges');
      container.appendChild(badges);
    }

    return badges;
  }

  function createBadge(kind, text) {
    const badge = document.createElement('span');
    badge.className = 'ccs-badge';
    badge.setAttribute('data-kind', kind);
    badge.textContent = text;
    return badge;
  }

  function updateChipBadges(chip, info) {
    const shadowRoot = chip.shadowRoot;
    if (!shadowRoot) return;

    const showBadges = options.enableRoleBadges && options.highlightMode !== 'background';
    const existing = shadowRoot.querySelector('.ccs-badges');

    if (!showBadges) {
      if (existing) existing.remove();
      return;
    }

    const badges = ensureBadgeContainer(shadowRoot);
    if (!badges) return;

    const nodes = [];
    if (info.isOwner) nodes.push(createBadge('owner', 'Owner'));
    if (info.isCommitter) nodes.push(createBadge('cq2', 'CQ+2'));
    if (info.canCr2) nodes.push(createBadge('cr2', 'CR+2'));

    if (nodes.length === 0) {
      badges.remove();
      return;
    }

    badges.replaceChildren(...nodes);
  }

  function scheduleAccountRetry(node) {
    if (!node) return;

    const attempts = Number(node.__ccsAccountRetryAttempts || 0);
    if (attempts >= 8) return;
    if (node.__ccsAccountRetryTimer) return;

    node.__ccsAccountRetryAttempts = attempts + 1;
    const delay = 100 + attempts * 80;

    node.__ccsAccountRetryTimer = setTimeout(() => {
      node.__ccsAccountRetryTimer = null;
      if (!node.isConnected) return;
      if (currentChange) debounceRestamp();
    }, delay);
  }

  function clearAccountRetry(node) {
    if (!node) return;
    node.__ccsAccountRetryAttempts = 0;
    if (node.__ccsAccountRetryTimer) {
      clearTimeout(node.__ccsAccountRetryTimer);
      node.__ccsAccountRetryTimer = null;
    }
  }

  function shouldShowIncomingForChip(chip, accountId, context) {
    if (context?.reviewerIds?.has(accountId)) return true;

    if (chip?.hasAttribute?.('removable')) return true;
    if (chip?.classList?.contains('newlyAdded')) return true;

    const root = chip?.getRootNode?.();
    const host = root && root.host ? root.host : null;
    if (host?.localName === 'gr-reply-dialog' || host?.localName === 'gr-account-list') {
      return true;
    }

    return false;
  }

  function applyChip(chip, context) {
    const accountId = findAccountId(chip);
    if (accountId == null) {
      scheduleAccountRetry(chip);
      return;
    }

    clearAccountRetry(chip);

    const info = deriveChipInfo(accountId, context);
    const shadowRoot = chip.shadowRoot;
    if (!shadowRoot) {
      scheduleAccountRetry(chip);
      return;
    }

    ensureChipStyle(shadowRoot);
    applyThemeToChip(chip);

    chip.setAttribute('data-ccs-highlight-mode', options.highlightMode);
    chip.toggleAttribute('data-ccs-committer', info.isCommitter);
    chip.toggleAttribute('data-ccs-owner', info.isOwner);
    chip.toggleAttribute('data-ccs-cr2', info.canCr2);

    updateChipBadges(chip, info);

    const shouldShowIncoming = shouldShowIncomingForChip(chip, accountId, context);
    updateIncomingBubble(chip, accountId, shouldShowIncoming);

    chip.removeAttribute('title');
  }

  function stampAllChips(context, changeView) {
    const roots = collectStampRoots(changeView);
    cleanupNonChipIncomingBubbles(roots);

    let chips = collectChipsFromRoots(roots);
    if (chips.length === 0) {
      chips = collectChipsDeep(document);
    }

    for (const chip of chips) {
      applyChip(chip, context);
    }
  }

  function applyThemeToPanel(panel) {
    const profile = getThemeProfile();
    panel.style.setProperty('--ccs-panel-bg', profile.panelBg);
    panel.style.setProperty('--ccs-panel-border', profile.panelBorder);
    panel.style.setProperty('--ccs-panel-text', profile.panelText);
    panel.style.setProperty('--ccs-panel-subtle', profile.panelSubtle);
    panel.style.setProperty('--ccs-warning-bg', profile.warningBg);
    panel.style.setProperty('--ccs-warning-border', profile.warningBorder);
    panel.style.setProperty('--ccs-warning-text', profile.warningText);
  }

  function findPanelAnchor(shadowRoot) {
    if (!shadowRoot) return null;
    return shadowRoot.querySelector('gr-change-summary, gr-change-header, gr-change-info, #changeViewHeader');
  }

  function ensurePanel(changeView) {
    const shadowRoot = changeView?.shadowRoot;
    if (!shadowRoot) return null;

    let style = shadowRoot.querySelector('style[data-ccs-panel-style]');
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-ccs-panel-style', 'true');
      style.textContent = PANEL_STYLE;
      shadowRoot.appendChild(style);
    }

    let panel = shadowRoot.querySelector('#ccs-readiness-panel');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'ccs-readiness-panel';

      const anchor = findPanelAnchor(shadowRoot);
      if (anchor?.parentNode) {
        anchor.parentNode.insertBefore(panel, anchor);
      } else {
        shadowRoot.appendChild(panel);
      }
    }

    return panel;
  }

  function removePanel(changeView) {
    const panel = changeView?.shadowRoot?.querySelector('#ccs-readiness-panel');
    if (panel) panel.remove();
  }

  function levelToken(label) {
    const token = String(label || '').toLowerCase();
    if (token === 'high' || token === 'medium' || token === 'low') return token;
    return null;
  }

  function setChipCaption(chip, visibleText, caption) {
    const text = String(visibleText || '').trim();
    const note = String(caption || '').trim();

    if (note) {
      chip.title = note;
      chip.setAttribute('aria-label', `${text}. ${note}`);
    } else {
      chip.setAttribute('aria-label', text);
      chip.removeAttribute('title');
    }
  }

  function createMetricChip(key, value, level = null, tone = 'risk', caption = '') {
    const chip = document.createElement('span');
    chip.className = 'ccs-metric';

    const levelValue = levelToken(level);
    if (levelValue) {
      chip.setAttribute('data-level', levelValue);
    }
    if (tone) {
      chip.setAttribute('data-tone', tone);
    }

    const keyEl = document.createElement('span');
    keyEl.className = 'ccs-metric-key';
    keyEl.textContent = key;

    const valueEl = document.createElement('span');
    valueEl.className = 'ccs-metric-value';
    valueEl.textContent = value;

    chip.append(keyEl, valueEl);
    setChipCaption(chip, `${key} ${value}`, caption);
    return chip;
  }

  function renderOwnerTrackSection(context) {
    const track = context.ownerTrack;
    if (!track) return null;

    const section = document.createElement('div');
    section.className = 'ccs-track';

    const head = document.createElement('div');
    head.className = 'ccs-track-head';

    const title = document.createElement('span');
    title.className = 'ccs-track-title';
    title.textContent = 'Owner quality';

    head.appendChild(title);

    if (track.state === 'ready') {
      const sample = document.createElement('span');
      sample.className = 'ccs-sample-note';
      sample.textContent = `${track.stats?.sampleSize ?? 0} CLs sampled`;
      head.appendChild(sample);
    }

    section.appendChild(head);

    if (track.state === 'loading' || track.state === 'error') {
      const message = document.createElement('p');
      message.className = 'ccs-track-message';
      message.textContent = track.summary || 'Track record unavailable';
      section.appendChild(message);
      return section;
    }

    if (track.state !== 'ready') {
      return section;
    }

    const stats = track.stats || {};
    if ((stats.sampleSize ?? 0) === 0) {
      const message = document.createElement('p');
      message.className = 'ccs-track-message';
      message.textContent = track.summary || 'No closed CLs found';
      section.appendChild(message);
      return section;
    }

    const trustLabel = track.trust?.label || 'n/a';
    const driveByLabel = track.driveBy?.label || 'n/a';
    const reviewCostLabel = track.reviewCost?.label || 'n/a';
    const confidenceLabel = track.confidence?.label || 'n/a';

    const riskRow = document.createElement('div');
    riskRow.className = 'ccs-metrics';
    riskRow.append(
      createMetricChip(
        'Trust',
        trustLabel,
        trustLabel,
        'trust',
        'Deterministic trust label. Low if review cost is high, medium for medium cost or unclear area, high otherwise.'
      ),
      createMetricChip(
        'Drive-by',
        driveByLabel,
        driveByLabel,
        'risk',
        'Soft drive-by signal from same-area familiarity only (yes/no/unknown).'
      ),
      createMetricChip(
        'Review cost',
        reviewCostLabel,
        reviewCostLabel,
        'risk',
        'Estimated reviewer effort from current diff complexity (file count and churn).'
      ),
      createMetricChip(
        'Confidence',
        confidenceLabel,
        null,
        'neutral',
        'Confidence in the estimate, primarily from available sample size.'
      )
    );
    section.appendChild(riskRow);

    return section;
  }

  function renderReadinessPanel(context, changeView) {
    if (!options.enableReadinessPanel) {
      removePanel(changeView);
      return;
    }

    const panel = ensurePanel(changeView);
    if (!panel) return;

    applyThemeToPanel(panel);

    panel.toggleAttribute('data-ccs-has-blockers', false);

    const children = [];
    if (options.enableContributorTrackRecord) {
      const trackSection = renderOwnerTrackSection(context);
      if (trackSection) {
        children.push(trackSection);
      }
    }

    panel.replaceChildren(...children);
  }

  function collectWatchRoots(changeView) {
    return collectStampRoots(changeView);
  }

  function containsAccountChip(node) {
    if (!(node instanceof Element)) return false;

    const triggerSelector = [
      'gr-account-chip',
      'gr-account-label',
      'gr-account-list',
      'gr-account-entry',
      'gr-reply-dialog',
      'gr-autocomplete',
    ].join(', ');

    if (node.matches(triggerSelector)) return true;
    if (node.querySelector && node.querySelector(triggerSelector)) return true;
    if (node.shadowRoot && node.shadowRoot.querySelector(triggerSelector)) return true;
    return false;
  }

  function shouldRestampForMutations(records) {
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) {
          if (containsAccountChip(node)) return true;
        }

        for (const node of record.removedNodes) {
          if (containsAccountChip(node)) return true;
        }

        if (containsAccountChip(record.target)) return true;
        continue;
      }

      if (record.type === 'attributes') {
        if (containsAccountChip(record.target)) return true;
        continue;
      }

      if (record.type === 'characterData') {
        const parent = record.target?.parentElement;
        if (containsAccountChip(parent)) return true;
      }
    }

    return false;
  }

  function disconnectMutationObservers() {
    for (const observer of rootObservers) {
      observer.disconnect();
    }
    rootObservers = [];
  }

  function debounceRestamp() {
    if (restampTimer != null) return;

    restampTimer = setTimeout(() => {
      restampTimer = null;
      if (currentChange) {
        scheduleApply(currentChange, currentChangeView);
      }
    }, 90);
  }

  function ensureMutationObservers(changeView) {
    disconnectMutationObservers();

    const roots = collectWatchRoots(changeView);
    for (const root of roots) {
      if (!root) continue;

      const observer = new MutationObserver((records) => {
        if (!currentChange || !currentContext) return;
        if (Date.now() < suppressObserverUntil) return;
        if (!shouldRestampForMutations(records)) return;
        debounceRestamp();
      });

      observer.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      rootObservers.push(observer);
    }
  }

  function tryApplyExistingChange() {
    const view = findChangeView();
    const change = view?.change;
    if (change) {
      onChangeData(change, view);
    }
  }

  async function init() {
    try {
      await customElements.whenDefined('gr-change-view');
    } catch (_err) {
      // no-op
    }

    installChangeHook();
    tryApplyExistingChange();

    setTimeout(tryApplyExistingChange, 200);
    setTimeout(tryApplyExistingChange, 1000);

    window.addEventListener('popstate', () => setTimeout(tryApplyExistingChange, 80));
    window.addEventListener('hashchange', () => setTimeout(tryApplyExistingChange, 80));
  }

  init();
})();
