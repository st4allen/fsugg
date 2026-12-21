---
name: fsugg-develop-debug
description: "Develop, debug and regression-test the FSUGG Tampermonkey userscript for EA FC Web App. Use for evolution freezes, SBC completion/save/submit failures, inventory or points solver changes, transfer prices, quick auctions, dialog lifecycle, settings and browser compatibility. 开发功能、排查卡死或回归时使用；仅操作 SBC 草稿使用 fsugg-sbc-inventory。"
---

# FSUGG development and debugging

Read [AGENTS.md](../../../AGENTS.md) and the relevant section of the
[development guide](../../../docs/development-guide.md). Source:
[fsugg.js](../../../fsugg.js). This skill does not require a particular harness,
browser tool name or MCP server.

## Procedure

1. **Define the behavior.** Record page, click path, expected/actual result,
   installed version, other scripts and whether settings/locked cards matter.
   Distinguish list vs fill-only, draft save vs submit, points vs ordinary SBC.
   For risky or ambiguous behavior, get the user's decision before editing.
2. **Verify the checkout.** Inspect Git status and relevant source/tests/history.
   Search exact symbols from the guide instead of loading the whole 24k-line file.
   Do not restore a historical experiment merely because a note says it worked.
3. **Establish the browser layer.** Reuse an authorized page when available.
   Check native EA objects and whether FSUGG's exposed `events`/`info` exist.
   Native-only pages cannot verify Tampermonkey storage, injection or the installed
   script. If browser tools are unavailable, continue with local tests and state
   that limitation; do not fabricate browser results.
4. **Locate the failing boundary.** Trace click -> configuration -> inventory ->
   search/validation -> native application -> save/response -> UI cleanup.
   Read only necessary controllers, method signatures and sanitized logs.
   A freeze may be a modal shield, long synchronous work or pending network request.
5. **Reproduce safely.** Use isolated native entities for chemistry/requirements;
   use source-extracted tests for faults, timeouts, duplicate callbacks and races.
   Stub purchases, listing and submission. Actual draft mutation needs permission.
6. **Implement the smallest complete fix.** Reuse existing helpers. Forward native
   arguments/return values. Use unique observable owners, finite waits, cancellation
   and cleanup. Recheck controller, item, selection and settings before applying
   asynchronous results. Never mask an error with a success-shaped fallback.
7. **Wire all surfaces.** Include translations/settings persistence, summaries,
   desktop/mobile controllers, redraw/re-entry and related warning behavior.
   Use native EA controls and scoped CSS; avoid global layout or selector changes.
8. **Validate progressively.** Run the focused existing test file, then
   `npm run validate`. For native contracts, inspect the live method rather than
   guessing it. Test the installed script only when that browser environment exists.
   Reload instead of hot-reinjecting the whole script; restore temporary probes.
9. **Report and curate.** State the exact behavior, evidence and limitations.
   Update the guide's relevant canonical section and tests; do not equate a stub
   invocation with a successful transaction or a valid lineup with a saved draft.

## Choose evidence by feature

- Completion/save, inventory/points and locks: guide sections 3–5 and 8.
- Dialogs, evolution and card rendering: sections 2, 6 and 8.
- Listing and prices: sections 6–8; never make a real trade for validation.
- Publishing or cross-harness loading: sections 9–10 and the
  [documentation index](../../../docs/index.md).

## Required boundaries

- Every UI change must pass native-style desktop (1280×800, 1440×900) and mobile
  (320px) viewport validation with real EA CSS and fonts; a simplified or hand-written
  preview never counts as mobile end-to-end proof.
- Do not print authentication objects or session IDs, even to diagnose a 401.
- `Exchange Players` on the ordinary SBC right pane is a hidden duplicate submission
  entry. Keep its DOM insertion anchor; retain the main Submit button and FSUGG checks.
- Quick auction has **no confirmation dialog**; only its successful service response
  produces the price toast. Other valuable-player confirmation flows remain intact.
- Bounded search failure means “not found within budget”, not mathematical
  impossibility. Unknown third-party prices are not zero.
- A DEV loader has been discussed but is **not implemented**. Do not advertise
  automatic local injection or installed-script E2E coverage as current features.
