# Private Chat Window and Deletion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Screen-fixed draggable chat and authenticated per-user/global message deletion.
**Architecture:** UI positioning remains local to modal; authenticated server transaction stores hiddenFor in existing JSON or deletes sender-owned records. Snapshot filtering uses the same server visibility metadata, with short-lived fences for in-flight mutations.
**Tech Stack:** React, TypeScript, PocketBase JS hooks, node:test.
**Spec:** docs/superpowers/specs/2026-11-19-private-chat-window-deletion-design.md

## Global Constraints
No schema migrations or balance changes. Keep typing isolated. Preserve pending sends. Stable checkpoint already verified. Owner approved server-side hiding 2026-11-19.

## Review Focus
- Stranger/recipient cannot delete another author's message globally.
- Hide metadata must survive concurrent reaction/read updates.
- Stale snapshots and failed actions cannot lose messages.
- Collapsed map input must work; camera cannot move window.
- Touch drag, resize and rotation keep header reachable.

### Task 1: Server deletion operation
- [ ] Write authorization/visibility tests with mocked transactional PocketBase records, run failing.
- [ ] Implement hook helper and authenticated route, canonical adapter method and visibility helper.
- [ ] Run tests including denial, repeated hide, preserved JSON, both participants.

### Task 2: Chat integration
- [ ] Filter hidden records in snapshots without acknowledging a pending send incorrectly.
- [ ] Add click menu and server-confirmed deletion; guard pending sends, failures/account switch.
- [ ] Fixed portal and local header pointer drag; transparent click-through collapsed overlay; resize clamp.
- [ ] Browser fixture tests: mobile/desktop, deletion options, failed delete, drag, collapse, typing render count.

### Task 3: Verify and deploy
- [ ] Run lint, world/characterization/regression suite and build. PowerShell health script conditional on pwsh availability.
- [ ] Review scoped diff, independent review of persistence/drag logic.
- [ ] Back up changed server hooks; stage and atomically publish, verify health and asset hashes.
No commits without owner instruction.
