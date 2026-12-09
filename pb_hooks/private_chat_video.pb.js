routerAdd("POST", "/api/basingse/private-chat-video", function (e) {
  var limits = require(__hooks + "/security_utils.js");
  if (!limits.checkRateLimit("private-video:" + e.auth.id, 6)) {
    return e.json(429, { message: "Слишком частая загрузка видео. Попробуйте через минуту." });
  }
  return require(__hooks + "/private_chat_video_utils.js").upload(e);
}, $apis.requireAuth("users"), $apis.bodyLimit(12 * 1024 * 1024 + 1));

routerAdd("GET", "/api/basingse/private-chat-video/{file}", function (e) {
  return require(__hooks + "/private_chat_video_utils.js").download(e);
}, $apis.requireAuth("users"));

cronAdd("clean-private-chat-videos", "*/1 * * * *", function () {
  require(__hooks + "/private_chat_video_utils.js").cleanExpired($app);
});
