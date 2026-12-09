-- ─── Basingse MMO — PocketBase performance indexes (2026-11 perf pass) ──────
-- Idempotent (IF NOT EXISTS). Apply to pb_data/data.db:
--   sqlite3 pb_data/data.db < scripts/sql/pb_performance_indexes.sql
-- (with PocketBase running is OK in WAL mode; a restart is NOT required)
-- Rollback: DROP INDEX <name>;
CREATE INDEX IF NOT EXISTS "idx_buildings_xy"            ON "buildings"      (x, y);
CREATE INDEX IF NOT EXISTS "idx_buildings_owner"         ON "buildings"      (ownerId);
CREATE INDEX IF NOT EXISTS "idx_buildings_bldid"         ON "buildings"      (buildingId);
CREATE INDEX IF NOT EXISTS "idx_buildings_gameid"        ON "buildings"      (gameId);
CREATE INDEX IF NOT EXISTS "idx_map_resources_zone"      ON "map_resources"  (zoneId);
CREATE INDEX IF NOT EXISTS "idx_map_resources_xy"        ON "map_resources"  (x, y);
CREATE INDEX IF NOT EXISTS "idx_map_resources_gameid_type" ON "map_resources" (gameId, type);
CREATE INDEX IF NOT EXISTS "idx_history_user_ts"         ON "history"        (userId, timestamp);
CREATE INDEX IF NOT EXISTS "idx_chat_messages_ts"        ON "chat_messages"  (timestamp);
CREATE INDEX IF NOT EXISTS "idx_presence_lastseen"       ON "presence"       (lastSeen);
CREATE INDEX IF NOT EXISTS "idx_tree_respawns_due"       ON "tree_respawns"  (status, respawnAt);
CREATE INDEX IF NOT EXISTS "idx_users_name"              ON "users"          (name);
ANALYZE;
