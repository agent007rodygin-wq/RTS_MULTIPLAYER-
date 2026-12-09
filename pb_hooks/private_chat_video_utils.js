var MAX_BYTES = 12 * 1024 * 1024;
var LIFETIME_MS = 10 * 60 * 1000;
var FILE_PATTERN = /^(\d{13})-([a-zA-Z0-9]{32})\.(mp4|webm)$/;

function videoFormat(bytes) {
  if (bytes.length < 12) return "";
  if (bytes[4] === 102 && bytes[5] === 116 && bytes[6] === 121 && bytes[7] === 112) return "mp4";
  if (bytes[0] !== 26 || bytes[1] !== 69 || bytes[2] !== 223 || bytes[3] !== 163) return "";
  for (var i = 4; i < Math.min(bytes.length - 6, 4096); i++) {
    if (bytes[i] === 66 && bytes[i + 1] === 130 && bytes[i + 2] === 132 &&
        bytes[i + 3] === 119 && bytes[i + 4] === 101 && bytes[i + 5] === 98 && bytes[i + 6] === 109) return "webm";
  }
  return "";
}

function getVideoDir(app) {
  return app.dataDir() + "/private_chat_videos";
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

function cleanVideos(dir, now) {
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

function canReadVideo(access, userId) {
  return Boolean(access && userId && (access.senderId === userId || access.recipientId === userId));
}

function upload(e) {
  var senderId = String(e.auth.id);
  var recipientId = String(e.request.header.get("X-Chat-Recipient") || "");
  if (!/^[a-zA-Z0-9]{1,32}$/.test(recipientId)) return e.json(400, { message: "Не удалось определить получателя видео." });
  try {
    e.app.findRecordById("users", recipientId);
  } catch (_) {
    return e.json(404, { message: "Получатель видео не найден." });
  }

  var dir = getVideoDir(e.app);
  var now = Date.now();
  $os.mkdirAll(dir, 448);
  var active = cleanVideos(dir, now);
  var senderCount = 0;
  for (var i = 0; i < active.length; i++) {
    var access = readAccess(dir, active[i]);
    if (access && access.senderId === senderId) senderCount++;
  }
  if (active.length >= 30 || senderCount >= 3) {
    return e.json(429, { message: "Лимит временных видео достигнут. Попробуйте через несколько минут." });
  }

  var bytes;
  try { bytes = toBytes(e.request.body, MAX_BYTES + 1); } catch (_) {
    return e.json(413, { message: "Видео должно быть не больше 12 МБ." });
  }
  if (bytes.length > MAX_BYTES) return e.json(413, { message: "Видео должно быть не больше 12 МБ." });
  var format = videoFormat(bytes);
  if (!format) return e.json(415, { message: "Выберите видео в формате MP4 или WebM." });

  var name = String(now) + "-" + $security.randomString(32) + "." + format;
  var file = dir + "/" + name;
  try {
    $os.writeFile(file, bytes, 384);
    $os.writeFile(file + ".json", toBytes(JSON.stringify({ senderId: senderId, recipientId: recipientId })), 384);
  } catch (_) {
    try { $os.remove(file); } catch (_) {}
    try { $os.remove(file + ".json"); } catch (_) {}
    return e.json(500, { message: "Не удалось сохранить видео." });
  }
  return e.json(200, { url: "/api/basingse/private-chat-video/" + name, expiresAt: now + LIFETIME_MS });
}

function download(e) {
  var name = String(e.request.pathValue("file") || "");
  var dir = getVideoDir(e.app);
  if (!FILE_PATTERN.test(name) || isExpired(name, Date.now()) || !canReadVideo(readAccess(dir, name), String(e.auth.id))) {
    return e.json(404, { message: "Видео недоступно." });
  }
  e.response.header().set("Cache-Control", "private, no-store");
  e.response.header().set("Content-Type", name.endsWith(".webm") ? "video/webm" : "video/mp4");
  return e.fileFS($os.dirFS(dir), name);
}

module.exports = { upload: upload, download: download, videoFormat: videoFormat, canReadVideo: canReadVideo, cleanExpired: function (app) { cleanVideos(getVideoDir(app), Date.now()); } };
