# Patrol mode and ground coexistence — 2026-11-20

Root causes: updateDoc movementColumnFastPath skipped JSON lookup, then replaced full25s metadata with empty current/rawJSON. Subsequent JSON writes trusted partial cache and could replace monsterMode/settings. Successful column-only writes now invalidate metadata keys; next JSON write loads complete server data. No new save fields, no record rewrites.

World reconciliation deduplicated by tile, selecting monster instead of road. Mobile70001..70010 now keyed by identity after existing ID dedup; static tile scoring unchanged. Roads and multiple same-tile NPCs retained. Data wasn't deleted by this render reconciliation.

Kotofey: own damaged bed candidate confirmed; stand mode and full-health excluded. Repair amount capped to missing health. Actual frame repair application tested:70->100, +30 feedback, HP persistence invoked. No healing strength/cooldown change; live timed player scenario not run.

Evidence: RED tests reproduced cache pollution and road loss;117/117 world tests pass;14 characterization scenarios pass;9/9 regressions pass; lint/build/scoped whitespace pass. Reviewer no important findings. Synthetic browser startup passes with all writes intercepted and zero JS errors. Existing bundle size warning; pwsh unavailable. Baseline build reproduces published index-BSvvB1KX hashdd95aa9a28612043b9957eaa2d95d54d868e990791761fe8bceef83e91bac659. New index-C7ib7Xli hash4139f67829ae84eba43a63f51f22d8561405386f0203f535ae3d88b7c521a5ac.

Frontend-only deployment backup /opt/basingsecryptocity/backups/patrol-mode-20261120/index.html. Assets first, index last, old assets retained. No PB restart, data changes, auth/session changes, or inferred patrol re-enabling. User chooses patrol again if already lost. Rollback restore previous HTML. Skills: systematic-debugging and project monster AI/PocketBase/state/realtime/safety/verification. Plan docs/superpowers/plans/2026-11-20-monster-patrol-persistence.md.
