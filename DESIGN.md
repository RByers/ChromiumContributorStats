# Chromium Contributor Stats — Extension Design

## Purpose
Enhance the Chromium code review UI by visually distinguishing accounts that are
**Chromium committers** (i.e. accounts permitted to vote Commit-Queue: +2).

## Key resources
| Resource | URL |
|---|---|
| Chromium code review | https://chromium-review.googlesource.com |
| Gerrit REST API reference | https://gerrit-review.googlesource.com/Documentation/rest-api.html |
| Gerrit REST changes API | https://gerrit-review.googlesource.com/Documentation/rest-api-changes.html |
| Gerrit REST accounts API | https://gerrit-review.googlesource.com/Documentation/rest-api-accounts.html |
| Gerrit source code | https://gerrit.googlesource.com/gerrit/+/refs/heads/master |
| Gerrit documentation | https://gerrit-review.googlesource.com/Documentation/ |

## What is a "Chromium committer"?
An account that has `permitted_voting_range.max >= 2` on the `Commit-Queue` label
for a given change. This is the same data Gerrit shows in the account hovercard
("Commit-Queue: +2").

## How committer status is determined
Gerrit already fetches change details with `DETAILED_LABELS` on every change page
load (hardcoded in `getChangeOptionsHex()` in the Gerrit frontend source). That
response includes, for each label, an `all[]` array of `ApprovalInfo` objects:

```
change.labels["Commit-Queue"].all[] → ApprovalInfo {
  _account_id: number
  name: string
  permitted_voting_range?: { min: number, max: number }
  value?: number
}
```

An account is a committer if their entry has `permitted_voting_range.max >= 2`.
Accounts not in `all[]` (e.g. most CCs) are treated as non-committers.

## DOM structure
Chromium review runs Gerrit's PolyGerrit frontend. All components use shadow DOM.
The change data lives on `gr-change-view`, reachable via:

```js
document.querySelector('gr-app')
  ?.shadowRoot?.querySelector('gr-app-element')
  ?.shadowRoot?.querySelector('gr-change-view')
  ?.change
```

Account chips are `gr-account-chip` custom elements (which contain
`gr-account-label` in their shadow root). They are scattered across multiple
shadow roots. Their `.account._account_id` property identifies the account.

## Architecture
- **No extra network requests** — reads data Gerrit already loaded.
- **Property setter intercept** — `gr-change-view` is a Lit custom element with a
  `change` property (getter/setter on its prototype). We intercept the setter via
  `Object.defineProperty` on `customElements.get('gr-change-view').prototype` so
  we know exactly when new change data arrives. One `requestAnimationFrame` later
  Lit has rendered the account chips and we stamp them all in a single walk. No
  polling, no MutationObservers, no `attachShadow` monkey-patching.
- **Initial load fallback** — if change data was already set before our content
  script ran, we read it directly from the existing `gr-change-view` instance and
  stamp immediately.
- **Per-element attribute + shadow DOM styling** —
  `data-chromium-committer="true|false"` is set on each `gr-account-chip`. The
  chip's own shadow root contains a `div.container` with a white background that
  covers any style on the host element, so the CSS rule is injected into each
  chip's shadow root using `:host([data-chromium-committer="true"]) .container`
  to override the container background.
- **SPA navigation** — the `change` setter fires again on each navigation, so
  chips are automatically re-stamped with the new change's data. No separate
  `pushState`/`popstate` handling is needed.

  ## References

  - [Gerrit source code](https://gerrit.googlesource.com/gerrit/)
  - [Gerrit rest API](https://gerrit-review.googlesource.com/Documentation/rest-api.html)
  - Example commit URLs to test:
    - [7683270](https://chromium-review.googlesource.com/c/chromium/src/+/7683270) - author and reviewers are committers
    - [7721818](https://chromium-review.googlesource.com/c/chromium/src/+/7721818) - author is not a committer, reviewer is
