/// <reference path="../pb_data/types.d.ts" />

var MAX_CHAT_IMAGES_GLOBAL = 30;
var MAX_CHAT_IMAGES_PER_USER = 3;
var CHAT_IMAGE_COOLDOWN_MS = 10 * 1000;
var CHAT_IMAGE_LIFETIME_MS = 10 * 60 * 1000;
var _lastChatImageUpload = {};

function getChatImageDir() {
  var dir = "/opt/basingsecryptocity/frontend/temp_chat_images";
  try {
    if (!$os.stat(dir).isDir()) {
      dir = __hooks + "/../public/temp_chat_images";
    }
  } catch (_e) {
    dir = __hooks + "/../public/temp_chat_images";
  }
  try { $os.mkdirAll(dir, 511); } catch (_e2) {}
  return dir;
}

function cleanExpiredChatImages() {
  try {
    var dir = getChatImageDir();
    var entries = [];
    try { entries = $os.readDir(dir); } catch (_e0) { return; }
    var now = Date.now();
    for (var i = 0; i < entries.length; i++) {
      try {
        var name = entries[i].name();
        if (!name || name.indexOf("img_") !== 0) continue;
        var parts = name.split("_");
        if (parts.length >= 3) {
          var fileTs = parseInt(parts[2], 10);
          if (fileTs > 0 && now - fileTs > CHAT_IMAGE_LIFETIME_MS) {
            $os.remove(dir + "/" + name);
            console.log("[EphemeralChat] Purged expired image:", name);
          }
        }
      } catch (_err) {}
    }
  } catch (_e) {}
}

function decodeBase64ToBytes(b64) {
  var b64chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var b64lookup = [];
  for (var i = 0; i < 256; i++) b64lookup[i] = -1;
  for (var i = 0; i < b64chars.length; i++) b64lookup[b64chars.charCodeAt(i)] = i;

  b64 = b64.replace(/[^A-Za-z0-9+/]/g, "");
  var len = b64.length;
  var placeHolders = b64.charAt(len - 2) === '=' ? 2 : (b64.charAt(len - 1) === '=' ? 1 : 0);
  var bytes = [];
  var l = len - placeHolders;

  for (var i = 0; i < l; i += 4) {
    var b1 = b64lookup[b64.charCodeAt(i)];
    var b2 = b64lookup[b64.charCodeAt(i + 1)];
    var b3 = i + 2 < l ? b64lookup[b64.charCodeAt(i + 2)] : 0;
    var b4 = i + 3 < l ? b64lookup[b64.charCodeAt(i + 3)] : 0;

    var num = (b1 << 18) | (b2 << 12) | (b3 << 6) | b4;
    bytes.push((num >> 16) & 255);
    if (i + 2 < l) bytes.push((num >> 8) & 255);
    if (i + 3 < l) bytes.push(num & 255);
  }
  return bytes;
}

function handleImageUpload(e, $app) {
  try {
    cleanExpiredChatImages();

    var body = e.requestInfo().body || {};
    var senderId = String(body.senderId || "").trim();
    var imageBase64 = String(body.imageBase64 || "").trim();

    if (!senderId) {
      return e.json(400, { success: false, error: "Требуется идентификатор отправителя" });
    }

    var now = Date.now();

    // 1. Проверка кулдауна
    if (_lastChatImageUpload[senderId] && now - _lastChatImageUpload[senderId] < CHAT_IMAGE_COOLDOWN_MS) {
      var waitSec = Math.ceil((CHAT_IMAGE_COOLDOWN_MS - (now - _lastChatImageUpload[senderId])) / 1000);
      return e.json(429, { success: false, error: "Слишком частая отправка картинок. Подождите " + waitSec + " сек." });
    }

    var dir = getChatImageDir();
    var entries = [];
    try { entries = $os.readDir(dir); } catch (_e) { entries = []; }

    var activeImages = [];
    var userActiveCount = 0;
    var safeSenderId = senderId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
    var userPrefix = "img_" + safeSenderId + "_";

    for (var i = 0; i < entries.length; i++) {
      var fName = entries[i].name();
      if (fName && fName.indexOf("img_") === 0) {
        activeImages.push(fName);
        if (fName.indexOf(userPrefix) === 0) {
          userActiveCount++;
        }
      }
    }

    // 2. Лимит на сервере: максимум 30 картинок
    if (activeImages.length >= MAX_CHAT_IMAGES_GLOBAL) {
      return e.json(429, {
        success: false,
        error: "Лимит картинок на сервере исчерпан (максимум " + MAX_CHAT_IMAGES_GLOBAL + " одновременно). Дождитесь удаления старых (хранятся 10 минут)."
      });
    }

    // 3. Лимит на пользователя: максимум 3 картинки
    if (userActiveCount >= MAX_CHAT_IMAGES_PER_USER) {
      return e.json(429, {
        success: false,
        error: "Вы не можете загрузить больше " + MAX_CHAT_IMAGES_PER_USER + " картинок одновременно. Подождите, пока удалятся предыдущие (хранятся 10 минут)!"
      });
    }

    // 4. Проверка формата и размера
    if (!imageBase64 || imageBase64.indexOf("data:image/") !== 0) {
      return e.json(400, { success: false, error: "Неверный формат изображения. Разрешены только JPG, PNG, WEBP, GIF." });
    }

    var commaIdx = imageBase64.indexOf(",");
    if (commaIdx === -1) {
      return e.json(400, { success: false, error: "Некорректные данные base64." });
    }

    var header = imageBase64.substring(0, commaIdx);
    var rawB64 = imageBase64.substring(commaIdx + 1);

    var ext = "jpg";
    if (header.indexOf("image/png") !== -1) ext = "png";
    else if (header.indexOf("image/webp") !== -1) ext = "webp";
    else if (header.indexOf("image/gif") !== -1) ext = "gif";

    var bytes = decodeBase64ToBytes(rawB64);
    if (!bytes || bytes.length === 0) {
      return e.json(400, { success: false, error: "Не удалось декодировать изображение." });
    }
    if (bytes.length > 2 * 1024 * 1024) {
      return e.json(400, { success: false, error: "Размер изображения превышает 2 МБ." });
    }

    var randHex = Math.floor(Math.random() * 0xffffffff).toString(16);
    var filename = "img_" + safeSenderId + "_" + now + "_" + randHex + "." + ext;
    var filePath = dir + "/" + filename;

    try {
      $os.writeFile(filePath, bytes, 420);
    } catch (err) {
      console.log("[EphemeralChat] Write error:", String(err));
      return e.json(500, { success: false, error: "Не удалось сохранить файл на сервере." });
    }

    _lastChatImageUpload[senderId] = now;
    var expiresAt = now + CHAT_IMAGE_LIFETIME_MS;

    return e.json(200, {
      success: true,
      imageUrl: "/temp_chat_images/" + filename,
      expiresAt: expiresAt
    });
  } catch (globalErr) {
    console.log("[EphemeralChat Error]", String(globalErr));
    return e.json(500, { success: false, error: String(globalErr) });
  }
}

module.exports = {
  cleanExpiredChatImages: cleanExpiredChatImages,
  handleImageUpload: handleImageUpload,
  MAX_CHAT_IMAGES_GLOBAL: MAX_CHAT_IMAGES_GLOBAL,
  MAX_CHAT_IMAGES_PER_USER: MAX_CHAT_IMAGES_PER_USER,
  CHAT_IMAGE_COOLDOWN_MS: CHAT_IMAGE_COOLDOWN_MS,
  CHAT_IMAGE_LIFETIME_MS: CHAT_IMAGE_LIFETIME_MS
};
