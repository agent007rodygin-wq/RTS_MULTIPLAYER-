/// <reference path="../pb_data/types.d.ts" />

routerAdd("POST", "/api/basingse/public-chat-voice", function (e) {
  var limits = require(__hooks + "/security_utils.js");
  if (!limits.checkRateLimit("public-voice:" + e.auth.id, 10)) {
    return e.json(429, { message: "Слишком частая отправка голосовых сообщений. Попробуйте через минуту." });
  }
  return require(__hooks + "/public_chat_voice_utils.js").upload(e);
}, $apis.requireAuth("users"), $apis.bodyLimit(2 * 1024 * 1024 + 1));

routerAdd("GET", "/api/basingse/public-chat-voice/{file}", function (e) {
  return require(__hooks + "/public_chat_voice_utils.js").download(e);
}, $apis.requireAuth("users"));

cronAdd("clean-public-chat-voices", "*/1 * * * *", function () {
  require(__hooks + "/public_chat_voice_utils.js").cleanExpired($app);
});

routerAdd("POST", "/api/basingse/private-chat-voice", function (e) {
  var limits = require(__hooks + "/security_utils.js");
  if (!limits.checkRateLimit("private-voice:" + e.auth.id, 10)) {
    return e.json(429, { message: "Слишком частая отправка голосовых сообщений." });
  }
  return require(__hooks + "/public_chat_voice_utils.js").upload(e, true);
}, $apis.requireAuth("users"), $apis.bodyLimit(2 * 1024 * 1024 + 1));

routerAdd("GET", "/api/basingse/private-chat-voice/{file}", function (e) {
  return require(__hooks + "/public_chat_voice_utils.js").download(e, true);
}, $apis.requireAuth("users"));
