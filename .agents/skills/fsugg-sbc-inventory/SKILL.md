---
name: fsugg-sbc-inventory
description: "Inspect and safely fill an EA FC Web App SBC draft using club/storage inventory, user card exclusions and native requirement validation. Use for inventory-first squad planning, concept-card shortages and points-SBC selection; never purchase or submit. 适用于实际读题、库存组阵与经授权填充草稿；不负责开发脚本。"
---

# FSUGG / EA FC inventory SBC operation

Read [AGENTS.md](../../../AGENTS.md) and sections 3–5 and 8 of the
[development guide](../../../docs/development-guide.md). Script helpers are in
[fsugg.js](../../../fsugg.js); use
[fsugg-develop-debug](../fsugg-develop-debug/SKILL.md) for implementation changes.

## 1. Establish scope

- Confirm the intended challenge, current draft/completion state and user limits.
  Ask separately if filling or saving is not authorized. Never purchase, list or
  submit cards in this workflow.
- Treat named exclusions and “no evolution/special cards” as this task's policy,
  not permanent defaults inherited from earlier conversations.
- Classify points vs ordinary SBC. For ordinary rules, inspect scope, count,
  eligibility operation and values; do not hardcode historical challenge IDs.
- Obtain non-brick slot indices and positions from the native squad. Do not assume
  every challenge requires 11 fillable slots.

## 2. Read complete, eligible inventory

- A club repository may be a partial cache. Check server stats and pagination,
  de-duplicate real item IDs and confirm the API's completion flag.
  Club search uses `retrievedAll`; the storage-item API uses `endOfList`.
  The points work-area inventory path uses its own club-search criteria and flags.
- Handle request failure/timeout/cancellation explicitly, not as an empty club.
- Honor installed locks and exclusions. A native-only browser does not automatically
  have FSUGG's `GM_*` data; get an authorized equivalent before risking cards.
- Distinguish real item ID, definition ID and player database ID. Recheck different
  versions of the same player and locked concepts, not just visible names.
- When prohibiting evolution, inspect the native evolution predicates and upgrade
  metadata. Do not reintroduce obsolete FC27 common/rare configuration.

## 3. Solve without changing the live draft

- Ordinary puzzle: hard-filter first, then bounded candidate search with cooperative
  yields. Native isolated squad validation is the final authority.
- Inventory solving rebuilds the non-brick lineup. Do not promise it preserves a
  manually inserted TOTW; use vacancy completion when that is the intended behavior.
- Points: use native `sbsScore`, remaining target and native selection limit.
  The global numeric rating cap is hard: never select above it or raise it automatically.
  Storage remains a separate preference. The settings button left of Solve Points opens
  a shared popup with the numeric +/- cap and points-applicable exclusions. It updates the same global cap,
  not just the current challenge; it does not remove existing manually selected cards.
- If concepts are allowed, label them as a purchase plan only. Try to reduce concept
  count, but do not claim a global minimum from bounded heuristic search.
  On authentication/rate-limit failures, report the blocker; never evade it.
- For multiple challenges, keep separate allocated real IDs and validate each draft.
  Multi-challenge backtracking is not a packaged current FSUGG feature; do not imply
  clicking the single-challenge solver performs global allocation.

## 4. Verify and apply only the authorized result

- Check unique real IDs and player identities, native rating/chemistry, formation,
  brick slots and `challenge.meetsRequirements()`. A heuristic score is insufficient.
- Immediately before writing, recheck challenge/controller, old selection, settings,
  exclusions and eligible inventory. Abort stale results.
- Fill atomically with rollback on mismatch. If only page filling was authorized,
  do not send a separate save request.
- If saving is explicitly authorized, wait for native `saveChallenge` success.
  Saving is not submitting; re-opening the draft is stronger persistence evidence.
- Points use the native work-area selection maps and model methods, not ordinary
  squad loading. Do not call `enterChallenge` just to test: it can initiate server state.

## Report

For each challenge report: requirements checked, real/concept counts, rating and
chemistry or points, draft filled vs saved, remaining shortages and **not submitted**.
Say when full inventory, installed locks or native browser validation was unavailable.
