# Public chat controls

User-approved scope: aligned players header, opacity slider, viewport-clamped resize, replies and jump to source, owner deletion for everyone and private hiding of other messages, per-tab minimized unread counts, unclipped larger transparent animated emoji/stickers, draft plus coordinate send, modern scrollbars.

Evidence: ChatPanel clips absolute picker via overflow-hidden. Location sender reads stale root chatInput while draft input owns external store. Public messages have data JSON compatible with additive reply/hidden metadata; no schema migration.

Ownership: server owns shared message deletion and per-user hiding; ChatPanel owns appearance, reply selection, size and unread UI. Preserve independent input store and gameplay rendering. Snapshot baseline silent; account changes reset UI. Hidden metadata survives stale updates.

Tasks:
1. Snapshot current touched source for rollback; implement pure unread tests and secure server actions with authorization tests.
2. Add local UI controls, portal picker/context menu, reply preview and metadata; connect canonical adapter and draft-aware coordinate sending.
3. Convert existing animated matte assets without changing codes or deleting originals; increase display dimensions.
4. Run lint/world tests/characterization/regression/build; synthetic browser desktop/mobile tests with no production writes; inspect source diff.
5. Publish only verified artifacts/hooks with backup and atomic HTML replacement; verify health and live assets.

Risk HIGH: multiplayer deletion. No bulk message operations, no resources/accounts/monsters modified. Rollback restores exact pre-task files and production hooks/HTML backups. pwsh health check unavailable unless installed.
