/// <reference path="../pb_data/types.d.ts" />
// Royal privilege utilities: queen-only daily privileges with server-side quotas.
// Stored in users.data JSON under `royalPrivileges`: { date, gloryImmunityUsed, pardonUsed, protectUsed }.

var ROYAL_PROTECT_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours

function royalTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function royalFindElectionRecord(app, electionId) {
  try {
    return app.findRecordById("elections", electionId);
  } catch (_e) {}
  try {
    return app.findFirstRecordByFilter("elections", "gameId = {:gid}", { gid: electionId.replace(/0+$/, "") });
  } catch (_e2) {}
  return null;
}

function royalGetQueenId(app) {
  var record = royalFindElectionRecord(app, "royal0000000000");
  if (!record) return "";
  var queenId = String(record.get("queenId") || "");
  if (queenId) return queenId;
  var raw = record.get("data");
  if (raw) {
    try {
      var parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return String((parsed && parsed.queenId) || "");
    } catch (_e) { return ""; }
  }
  return "";
}

function royalAuthRecord(e) {
  var headers = {};
  try { headers = e.requestInfo().headers || {}; } catch (_e) {}
  var token = String(headers["Authorization"] || headers["authorization"] || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try { return $app.findAuthRecordByToken(token); } catch (_e2) { return null; }
}

function royalParseData(record) {
  var raw = record.get("data");
  if (!raw) return {};
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  try { return JSON.parse(String(raw)) || {}; } catch (_e) { return {}; }
}

function royalDailyPrivileges(data) {
  var stored = data.royalPrivileges;
  var today = royalTodayKey();
  if (!stored || typeof stored !== "object" || stored.date !== today) {
    return { date: today, gloryImmunityUsed: false, pardonUsed: false, protectUsed: false };
  }
  return {
    date: today,
    gloryImmunityUsed: Boolean(stored.gloryImmunityUsed),
    pardonUsed: Boolean(stored.pardonUsed),
    protectUsed: Boolean(stored.protectUsed)
  };
}

// Returns true if the queen immunity was consumed for today (caller skips the penalty).
function royalTryAbsorbGloryHit(app, targetRecord) {
  var queenId = royalGetQueenId(app);
  if (!queenId || String(targetRecord.id) !== queenId) return false;
  var data = royalParseData(targetRecord);
  var daily = royalDailyPrivileges(data);
  if (daily.gloryImmunityUsed) return false;
  daily.gloryImmunityUsed = true;
  data.royalPrivileges = daily;
  targetRecord.set("data", JSON.stringify(data));
  app.save(targetRecord);
  console.log("[RoyalPrivilege] glory immunity consumed for queen " + targetRecord.id);
  return true;
}

module.exports = {
  royalGetQueenId: royalGetQueenId,
  royalAuthRecord: royalAuthRecord,
  royalParseData: royalParseData,
  royalDailyPrivileges: royalDailyPrivileges,
  royalTryAbsorbGloryHit: royalTryAbsorbGloryHit,
  royalTodayKey: royalTodayKey,
  ROYAL_PROTECT_DURATION_MS: ROYAL_PROTECT_DURATION_MS,
};
