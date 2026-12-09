var MAX_BYTES = 2 * 1024 * 1024;
var LIFETIME_MS = 10 * 60 * 1000;
var FILE_PATTERN = /^(\d{13})-([a-zA-Z0-9]{32})\.(webm|ogg|mp4|wav)$/;

function voiceFormat(bytes) {
  if (!bytes || bytes.length < 12) return "";
  // MP4 / M4A (ftyp at offset 4)
  if (bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112) return "mp4";
  // OggS
  if (bytes[0] === 79 && bytes[1] === 103 && bytes[2] === 103 && bytes[3] === 83) return "ogg";
  // RIFF....WAVE
  if (bytes[0] === 82 && bytes[1] === 73 && bytes[2] === 70 && bytes[3] === 70 &&
      bytes[8] === 87 && bytes[9] === 65 && bytes[10] === 86 && bytes[11] === 69) return "wav";
  // WebM (EBML header 1A 45 DF A3)
  if (bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163) {
    for (var i = 4; i < Math.min(bytes.length - 4, 4096); i++) {
      if (bytes[i] === 119 && bytes[i + 1] === 101 && bytes[i + 2] === 98 && bytes[i + 3] === 109) return "webm";
    }
    return "webm";
  }
  return "";
}

function contentTypeForExt(name) {
  if (name.endsWith(".ogg")) return "audio/ogg";
  if (name.endsWith(".mp4")) return "audio/mp4";
  if (name.endsWith(".wav")) return "audio/wav";
  return "audio/webm";
}

function getVoiceDir(app, privateChat) {
  if (privateChat) return app.dataDir() + "/private_chat_voices";
  return app.dataDir() + "/public_chat_voices";
}

function isExpired(file, now) {
  var match = FILE_PATTERN.exec(file);
  return !match || Number(match[1]) + LIFETIME_MS <= now;
}

function readAccess(dir, name) {
  try {
    return JSON.parse(toString($os.readFile(dir + "/" + name + ".json")));
  } catch (_) {
    return null;
  }
}

function cleanVoices(dir, now) {
  var entries;
  try { entries = $os.readDir(dir); } catch (_) { return []; }
  var active = [];
  for (var i = 0; i < entries.length; i++) {
    var name = entries[i].name();
    var base = name.replace(/\.json$/, "");
    if (!FILE_PATTERN.test(base)) continue;
    if (isExpired(base, now)) {
      try { $os.remove(dir + "/" + name); } catch (_) {}
    } else if (base === name) {
      active.push(name);
    }
  }
  return active;
}

function canReadVoice(app, access, userRecord) {
  if (!access || !userRecord) return false;
  var userId = String(userRecord.id);
  if (access.senderId === userId) return true;
  if (access.tab === "private") return Boolean(access.recipientId && access.recipientId === userId);
  if (access.tab !== "clan") return true;
  var userClanId = String(userRecord.getString("clanId") || "").trim();
  if (userClanId && access.clanId && userClanId === String(access.clanId)) return true;
  try {
    var clan = app.findFirstRecordByFilter("clans", "leaderId = {:uid}", { uid: userId });
    if (clan && String(clan.getString("gameId") || clan.id) === String(access.clanId)) return true;
  } catch (_) {}
  return false;
}

function upload(e, privateChat) {
  var senderId = String(e.auth.id);
  var now = Date.now();
  var rawData = {};
  try { rawData = JSON.parse(e.auth.getString("data") || "{}") || {}; } catch (_) {}
  var banEnd = Math.max(Number(e.auth.get("banEndTime")) || 0, Number(rawData.banEndTime) || 0);
  var tab = privateChat ? "private" : String(e.request.header.get("X-Chat-Tab") || "general").trim();
  if (!privateChat && ["general", "banya", "loot", "clan", "police"].indexOf(tab) === -1) {
    return e.json(400, { message: "Неверная вкладка чата." });
  }
  if (banEnd > now && tab !== "banya" && tab !== "clan") {
    return e.json(403, { message: "Вы забанены и можете отправлять голос только в бане или клане." });
  }

  var recipientId = "";
  if (privateChat) {
    recipientId = String(e.request.header.get("X-Chat-Recipient") || "");
    if (!/^[a-zA-Z0-9]{1,32}$/.test(recipientId)) return e.json(400, { message: "Получатель не найден." });
    try { e.app.findRecordById("users", recipientId); } catch (_) {
      return e.json(404, { message: "Получатель не найден." });
    }
  }
  var clanId = String(e.request.header.get("X-Chat-Clan-Id") || "").trim().slice(0, 40);
  var durationSec = Math.max(1, Math.min(60, Math.round(Number(e.request.header.get("X-Voice-Duration") || 1) || 1)));

  var dir = getVoiceDir(e.app, privateChat);
  $os.mkdirAll(dir, 448);
  var active = cleanVoices(dir, now);
  var senderCount = 0;
  for (var i = 0; i < active.length; i++) {
    var access = readAccess(dir, active[i]);
    if (access && access.senderId === senderId) senderCount++;
  }
  if (active.length >= 60 || senderCount >= 5) {
    return e.json(429, { message: "Лимит временных голосовых сообщений достигнут. Попробуйте через несколько минут." });
  }

  var bytes;
  try { bytes = toBytes(e.request.body, MAX_BYTES + 1); } catch (_) {
    return e.json(413, { message: "Голосовое сообщение не должно превышать 2 МБ." });
  }
  if (!bytes || bytes.length === 0) return e.json(400, { message: "Пустая аудиозапись." });
  if (bytes.length > MAX_BYTES) return e.json(413, { message: "Голосовое сообщение не должно превышать 2 МБ." });

  var format = voiceFormat(bytes);
  if (!format) return e.json(415, { message: "Неподдерживаемый формат аудио." });

  var name = String(now) + "-" + $security.randomString(32) + "." + format;
  var file = dir + "/" + name;
  try {
    $os.writeFile(file, bytes, 384);
    $os.writeFile(file + ".json", toBytes(JSON.stringify({
      senderId: senderId,
      tab: tab,
      recipientId: recipientId,
      clanId: tab === "clan" ? clanId : "",
      durationSec: durationSec
    })), 384);
  } catch (_) {
    try { $os.remove(file); } catch (_) {}
    try { $os.remove(file + ".json"); } catch (_) {}
    return e.json(500, { message: "Не удалось сохранить голосовое сообщение." });
  }

  return e.json(200, {
    url: "/api/basingse/" + (privateChat ? "private" : "public") + "-chat-voice/" + name,
    expiresAt: now + LIFETIME_MS,
    durationSec: durationSec
  });
}

function download(e, privateChat) {
  var name = String(e.request.pathValue("file") || "");
  var dir = getVoiceDir(e.app, privateChat);
  var access = FILE_PATTERN.test(name) ? readAccess(dir, name) : null;
  if (isExpired(name, Date.now()) || !access || (access.tab === "private") !== Boolean(privateChat) ||
      !canReadVoice(e.app, access, e.auth)) {
    return e.json(404, { message: "Голосовое сообщение удалено (срок хранения 10 минут)." });
  }
  e.response.header().set("Cache-Control", "private, no-store");
  e.response.header().set("Content-Type", contentTypeForExt(name));
  return e.fileFS($os.dirFS(dir), name);
}

module.exports = {
  LIFETIME_MS: LIFETIME_MS,
  MAX_BYTES: MAX_BYTES,
  FILE_PATTERN: FILE_PATTERN,
  voiceFormat: voiceFormat,
  isExpired: isExpired,
  canReadVoice: canReadVoice,
  upload: upload,
  download: download,
  cleanExpired: function (app) { cleanVoices(getVoiceDir(app), Date.now()); cleanVoices(getVoiceDir(app, true), Date.now()); }
};
