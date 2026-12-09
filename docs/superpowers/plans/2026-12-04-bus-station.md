# Bus Station Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the bus station's bespoke window and persistent bus/staff purchases without routes or map motion.

**Architecture:** A dedicated modal reuses the taxi window layout language but has separate imagery and state. A PocketBase authenticated command keeps the fleet on building `data.busStation`; server transaction debits gold and updates the building. A building request guard preserves this server-owned key against stale client writes.

**Tech Stack:** React, TypeScript, CSS modules, PocketBase JS hooks, Node tests, generated PNG/WebP assets.

**Spec:** `docs/superpowers/specs/2026-12-04-bus-station-design.md`

## Global Constraints

- Keep building 7980021's existing 1800 coins per cycle and all existing building stats.
- Bus prices: 500000, 1000000, 1500000; staff prices: 2500, 4000, 6000.
- No routes, map motion, passenger trips or fabricated trip statistics.
- Do not modify taxi behavior or deploy.

## Review Focus

- Same purchase command retried after timeout: one debit and one fleet increment.
- Stale building PATCH with old data: server bus fleet survives.
- Browser reload or another device: purchased fleet reappears from server.
- Insufficient gold and non-owner: no state mutation.
- Mixed old/new frontends: no bus state loss or executable unfinished controls.

---

### Task 1: Server-owned fleet command

**Files:** Create `pb_hooks/bus_station_rules.cjs`, `pb_hooks/bus_station.pb.js`; test `tests/bus-station-rules.test.mjs`.

**Interfaces:** `busStationRules` exports price map, `readState(data)`, `purchase(state, kind, requestId)`; POST `/api/basingse/bus-station` accepts `status` or `buy` and returns `{fleet,staff,spent,confirmedRequest}`.

- [x] Write tests for class/staff prices, duplicate request ID and malformed state; confirm fail.
- [x] Implement rules and transactional route with building ownership/availability and gold checks.
- [x] Guard `data.busStation` during ordinary building updates and creates.
- [x] Run targeted tests, confirm pass.

### Task 2: Client window and request adapter

**Files:** Create `src/components/game/BusStationModal.tsx`, `src/components/game/BusStationModal.module.css`; modify `src/components/game/SelectedBuildingModal.tsx`, `src/pocketbase.ts`; test `tests/bus-station-ui.test.mjs` as feasible.

**Interfaces:** `requestBusStation(action, buildingId, kind?, requestId?)` returns fleet status; `BusStationModal` takes existing building action props and shows all five tabs.

- [ ] Add automated failing render/contract checks for the bus-only entry point and no route buttons. Local Chromium visual and interaction checks were run instead; this check remains open.
- [x] Implement adapter and modal. Persist unresolved request ID locally and reconcile it by server status before allowing another purchase.
- [x] Verify production actions and existing taxi entry point remain intact.

### Task 3: Bespoke imagery and visual checks

**Files:** Create `public/Gui/BusStationGui/*` image assets and use them from bus modal.

- [x] Save and inspect generated station, emblem and three bus class images; keep existing map sprite.
- [x] Tune blue/violet styling and check layout at desktop and narrow viewport.
- [x] Run TypeScript lint, targeted Node tests, regression worker and diff review. Do not deploy.
