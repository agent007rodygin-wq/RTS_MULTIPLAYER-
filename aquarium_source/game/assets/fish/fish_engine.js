/**
 * FishEngine — universal, data-driven sprite-sheet animation & behavior engine
 * Designed to support 50+ fish species via JSON configuration.
 * Includes Mouth-Based Navigation, Universal Anti-Stuck System, FSM Transition Log, and Debug Overlay.
 */
(function (global) {
  "use strict";

  var STATES = {
    SWIM_LEFT: "SWIM_LEFT",
    SWIM_RIGHT: "SWIM_RIGHT",
    TURN_LEFT: "TURN_LEFT",
    TURN_RIGHT: "TURN_RIGHT",
    IDLE: "IDLE",
    SEEK_FOOD: "SEEK_FOOD",
    EAT_LEFT: "EAT_LEFT",
    EAT_RIGHT: "EAT_RIGHT"
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function formatTimeStamp() {
    var d = new Date();
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    var ss = String(d.getSeconds()).padStart(2, "0");
    var ms = String(d.getMilliseconds()).padStart(3, "0");
    return hh + ":" + mm + ":" + ss + "." + ms;
  }

  /* ==================== ASSET REGISTRY (shared across instances) ==================== */
  var FishAssetRegistry = {
    _cache: Object.create(null),

    loadSpecies: function (speciesId, jsonUrl) {
      if (this._cache[speciesId]) {
        return this._cache[speciesId];
      }
      var baseDir = jsonUrl.slice(0, jsonUrl.lastIndexOf("/") + 1);
      var configPromise = (global.FISH_CONFIGS && global.FISH_CONFIGS[speciesId])
        ? Promise.resolve(global.FISH_CONFIGS[speciesId])
        : fetch(jsonUrl).then(function (res) {
            if (!res.ok) throw new Error("Failed to load " + jsonUrl + " (" + res.status + ")");
            return res.json();
          });

      var promise = configPromise.then(function (config) {
        var sheets = Object.create(null);
        var imgPromises = [];
        var animKeys = Object.keys(config.animations || {});

        animKeys.forEach(function (key) {
          var anim = config.animations[key];
          if (!anim || !anim.spriteSheet || sheets[anim.spriteSheet]) return;
          var img = new Image();
          sheets[anim.spriteSheet] = img;
          imgPromises.push(
            new Promise(function (resolve, reject) {
              img.onload = function () { resolve(); };
              img.onerror = function () { reject(new Error("Failed to load " + baseDir + anim.spriteSheet)); };
              img.src = baseDir + anim.spriteSheet;
            })
          );
        });

        // Precompute nominal smoothed mouth offsets relative to anchor for swim_left & swim_right
        var nominalMouth = { left: { dx: -170, dy: 8 }, right: { dx: 170, dy: 8 } };
        ["left", "right"].forEach(function (dir) {
          var anim = config.animations && config.animations["swim_" + dir];
          if (anim && anim.frames && anim.frames.length) {
            var ax = config.anchor ? config.anchor.x : (anim.frameWidth || 544) * 0.5;
            var ay = config.anchor ? config.anchor.y : (anim.frameHeight || 384) * 0.5;
            var sx = 0, sy = 0, cnt = 0;
            for (var i = 0; i < anim.frames.length; i++) {
              var m = anim.frames[i].mouth;
              if (m && m.length >= 2) {
                sx += (m[0] - ax);
                sy += (m[1] - ay);
                cnt++;
              }
            }
            if (cnt > 0) {
              nominalMouth[dir] = { dx: sx / cnt, dy: sy / cnt };
            }
          }
        });

        return Promise.all(imgPromises).then(function () {
          return {
            id: speciesId,
            config: config,
            sheets: sheets,
            nominalMouth: nominalMouth
          };
        });
      });

      this._cache[speciesId] = promise;
      return promise;
    }
  };

  /* ==================== SPRITE ANIMATOR ==================== */
  function SpriteAnimator(assetBundle) {
    this.config = assetBundle.config;
    this.sheets = assetBundle.sheets;
    this.currentKey = null;
    this.frameIndex = 0;
    this.acc = 0;
    this.speedMul = 1.0;
    this.finished = false;
    this._firedEvents = Object.create(null);
    this.onEvent = null;
    this.onComplete = null;
  }

  SpriteAnimator.prototype.play = function (animKey, opts) {
    opts = opts || {};
    if (this.currentKey === animKey && !opts.restart && !this.finished) {
      if (typeof opts.speedMul === "number") this.speedMul = opts.speedMul;
      return;
    }
    if (!this.config.animations || !this.config.animations[animKey]) return;
    this.currentKey = animKey;
    this.frameIndex = 0;
    this.acc = 0;
    this.finished = false;
    this.speedMul = typeof opts.speedMul === "number" ? opts.speedMul : 1.0;
    this._firedEvents = Object.create(null);
  };

  SpriteAnimator.prototype.update = function (dt) {
    if (!this.currentKey || this.finished) return;
    var anim = this.config.animations[this.currentKey];
    if (!anim || !anim.frameCount) return;

    var fps = (anim.fps || 24) * this.speedMul;
    if (fps <= 0) return;
    var step = 1 / fps;
    this.acc += dt;

    while (this.acc >= step) {
      this.acc -= step;
      this._checkEvents(anim);

      if (this.frameIndex < anim.frameCount - 1) {
        this.frameIndex += 1;
        this._checkEvents(anim);
      } else {
        var isLoop = anim.playMode === "loop" || anim.loop === true;
        if (isLoop) {
          this.frameIndex = 0;
          this._firedEvents = Object.create(null);
        } else {
          this.finished = true;
          this.acc = 0;
          if (typeof this.onComplete === "function") {
            this.onComplete(this.currentKey);
          }
          break;
        }
      }
    }
  };

  SpriteAnimator.prototype._checkEvents = function (anim) {
    if (!anim.events) return;
    var keys = Object.keys(anim.events);
    for (var i = 0; i < keys.length; i++) {
      var evName = keys[i];
      if (this._firedEvents[evName]) continue;
      var ev = anim.events[evName];
      if (ev && typeof ev.frame === "number" && this.frameIndex >= ev.frame) {
        this._firedEvents[evName] = true;
        if (typeof this.onEvent === "function") {
          this.onEvent(evName, this.currentKey, this.frameIndex);
        }
      }
    }
  };

  SpriteAnimator.prototype.getCurrentFrame = function () {
    if (!this.currentKey) return null;
    var anim = this.config.animations[this.currentKey];
    if (!anim || !anim.frames) return null;
    return {
      anim: anim,
      sheet: this.sheets[anim.spriteSheet],
      frame: anim.frames[this.frameIndex] || anim.frames[0]
    };
  };

  /* ==================== FISH COLOR SYSTEM (selective HSL recoloring + LRU cache) ==================== */
  var COLOR_PROFILES = {
    golden:   { id: "golden",   label: "Golden",   labelRu: "Золотистый",  bypass: true,  targetHue: 40,  hueSpread: 1.0,  satMul: 1.00, lumMul: 1.00, lumLift: 0.00, contrast: 1.00 },
    silver:   { id: "silver",   label: "Silver",   labelRu: "Серебристый", bypass: false, targetHue: 210, hueSpread: 0.35, satMul: 0.18, lumMul: 1.06, lumLift: 0.02, contrast: 1.08 },
    red:      { id: "red",      label: "Red",      labelRu: "Красный",     bypass: false, targetHue: 4,   hueSpread: 0.55, satMul: 1.45, lumMul: 0.94, lumLift: 0.00, contrast: 1.06 },
    blue:     { id: "blue",     label: "Blue",     labelRu: "Голубой",     bypass: false, targetHue: 204, hueSpread: 0.50, satMul: 1.24, lumMul: 1.00, lumLift: 0.00, contrast: 1.04 },
    emerald:  { id: "emerald",  label: "Emerald",  labelRu: "Изумрудный",  bypass: false, targetHue: 150, hueSpread: 0.50, satMul: 1.25, lumMul: 0.95, lumLift: 0.00, contrast: 1.06 },
    purple:   { id: "purple",   label: "Purple",   labelRu: "Фиолетовый",  bypass: false, targetHue: 274, hueSpread: 0.55, satMul: 1.22, lumMul: 0.96, lumLift: 0.00, contrast: 1.06 },
    pink:     { id: "pink",     label: "Pink",     labelRu: "Розовый",     bypass: false, targetHue: 334, hueSpread: 0.50, satMul: 1.15, lumMul: 1.07, lumLift: 0.02, contrast: 1.02 },
    pearl:    { id: "pearl",    label: "Pearl",    labelRu: "Жемчужный",   bypass: false, targetHue: 295, hueSpread: 0.65, satMul: 0.24, lumMul: 1.14, lumLift: 0.06, contrast: 0.96 },
    graphite: { id: "graphite", label: "Graphite", labelRu: "Графитовый",  bypass: false, targetHue: 215, hueSpread: 0.30, satMul: 0.16, lumMul: 0.62, lumLift: -0.04, contrast: 1.16 }
  };

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    var min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    var h = 0, s = 0, l = (max + min) * 0.5;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hslToRgb(h, s, l) {
    var hn = ((h % 360) + 360) % 360 / 360;
    if (s <= 0) {
      var v = Math.round(clamp(l, 0, 1) * 255);
      return [v, v, v];
    }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    var p = 2 * l - q;
    return [
      Math.round(clamp(hue2rgb(p, q, hn + 1 / 3), 0, 1) * 255),
      Math.round(clamp(hue2rgb(p, q, hn), 0, 1) * 255),
      Math.round(clamp(hue2rgb(p, q, hn - 1 / 3), 0, 1) * 255)
    ];
  }

  var FishColorSystem = {
    PROFILES: COLOR_PROFILES,
    maxEntries: 54,
    _cache: new Map(),

    resolveSpec: function (profileOrSpec) {
      if (!profileOrSpec) return null;
      if (typeof profileOrSpec === "string") {
        var base = COLOR_PROFILES[profileOrSpec];
        if (!base) return null;
        return {
          key: base.id,
          bypass: !!base.bypass,
          targetHue: base.targetHue,
          hueSpread: base.hueSpread,
          hueOffset: 0,
          satMul: base.satMul,
          lumMul: base.lumMul,
          lumLift: base.lumLift,
          contrast: base.contrast
        };
      }
      if (typeof profileOrSpec === "object") {
        var b = COLOR_PROFILES[profileOrSpec.profile || "golden"] || COLOR_PROFILES.golden;
        var hOff = typeof profileOrSpec.hueOffset === "number" ? profileOrSpec.hueOffset : 0;
        var sMul = typeof profileOrSpec.satMul === "number" ? profileOrSpec.satMul : b.satMul;
        var lMul = typeof profileOrSpec.lumMul === "number" ? profileOrSpec.lumMul : b.lumMul;
        var bypass = b.bypass && Math.abs(hOff) < 0.5 && Math.abs(sMul - 1) < 0.01 && Math.abs(lMul - 1) < 0.01;
        return {
          key: b.id + ":" + Math.round(hOff) + ":" + sMul.toFixed(2) + ":" + lMul.toFixed(2),
          bypass: bypass,
          targetHue: b.targetHue,
          hueSpread: b.hueSpread,
          hueOffset: hOff,
          satMul: sMul,
          lumMul: lMul,
          lumLift: b.lumLift,
          contrast: b.contrast
        };
      }
      return null;
    },

    getTintedSheet: function (sheet, sheetKey, profileOrSpec) {
      if (!sheet || !sheet.complete || !sheet.naturalWidth) return sheet;
      var spec = this.resolveSpec(profileOrSpec);
      if (!spec || spec.bypass) return sheet;

      var cacheKey = sheetKey + "|" + spec.key;
      if (this._cache.has(cacheKey)) {
        var hit = this._cache.get(cacheKey);
        this._cache.delete(cacheKey);
        this._cache.set(cacheKey, hit);
        return hit;
      }

      var w = sheet.naturalWidth, h = sheet.naturalHeight;
      var canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      var cctx = canvas.getContext("2d");
      cctx.drawImage(sheet, 0, 0);

      var imgData = cctx.getImageData(0, 0, w, h);
      var d = imgData.data;
      var tHue = spec.targetHue, hSpread = spec.hueSpread, hOff = spec.hueOffset;
      var sMul = spec.satMul, lMul = spec.lumMul, lLift = spec.lumLift, contrast = spec.contrast;

      for (var i = 0; i < d.length; i += 4) {
        var a = d[i + 3];
        if (a < 8) continue;

        var r = d[i], g = d[i + 1], b = d[i + 2];
        var hsl = rgbToHsl(r, g, b);
        var ph = hsl[0], ps = hsl[1], pl = hsl[2];

        // Protect dark eyes / pupil
        var eyeKeep = 0;
        if (pl < 0.24 && ps < 0.38) {
          eyeKeep = clamp((0.24 - pl) / 0.10, 0, 1) * clamp((0.38 - ps) / 0.16, 0, 1);
        }
        // Protect neutral white belly / translucent neutral fins & bright specular highlights
        var satMask = clamp((ps - 0.06) / 0.14, 0, 1);
        var hiMask = 1 - clamp((pl - 0.82) / 0.15, 0, 1);
        var mask = satMask * hiMask * (1 - eyeKeep);
        if (mask <= 0.005) continue;

        var newH = tHue + (ph - 40) * hSpread + hOff;
        var newS = clamp(ps * sMul, 0, 1);
        var lCentered = (pl - 0.5) * contrast + 0.5;
        var newL = clamp(lCentered * lMul + lLift, 0.02, 0.98);
        var rgb = hslToRgb(newH, newS, newL);

        d[i] = Math.round(r + (rgb[0] - r) * mask);
        d[i + 1] = Math.round(g + (rgb[1] - g) * mask);
        d[i + 2] = Math.round(b + (rgb[2] - b) * mask);
      }

      cctx.putImageData(imgData, 0, 0);
      this._cache.set(cacheKey, canvas);
      while (this._cache.size > this.maxEntries) {
        var oldestKey = this._cache.keys().next().value;
        this._cache.delete(oldestKey);
      }
      return canvas;
    },

    clearCache: function () {
      this._cache.clear();
    },

    getCacheStats: function () {
      return { size: this._cache.size, maxEntries: this.maxEntries };
    }
  };

  /* ==================== UNIVERSAL SPRITE FISH ==================== */
  function SpriteFish(opts) {
    this.id = (opts.pet && opts.pet.id) || (opts.speciesId + "_" + Math.random().toString(36).slice(2, 7));
    this.speciesId = opts.speciesId;
    this.pet = opts.pet;
    this.tint = opts.tint || (opts.pet && opts.pet.tint) || null;
    this.tintProfile = (typeof opts.tintProfile !== "undefined") ? opts.tintProfile : (opts.pet && opts.pet.tintProfile) || null;
    this.behavior = Object.assign({
      widthFraction: 0.10,
      minWidthPx: 92,
      maxWidthPx: 210,
      bodyFillRatio: 0.82,
      baseSpeed: 76,
      seekSpeedMul: 1.55,
      accel: 3.0,
      turnBrake: 5.5,
      maxPitchRad: 0.36,
      idleChance: 0.22,
      antiStuckTimeout: 3.5,
      maxConsecutiveTurns: 2,
      blacklistDuration: 8.0
    }, opts.behavior || {});

    this.getBounds = opts.getBounds;
    this.getGrowthScaleRatio = typeof opts.getGrowthScaleRatio === "function" ? opts.getGrowthScaleRatio : null;
    this._sizeTween = null;
    this.onConsumeFood = opts.onConsumeFood;
    this.onSpawnBubble = opts.onSpawnBubble;

    // Deterministic per-pet personality & virtual depth
    this.personality = FishInteractionSystem.initPersonality(this.id, opts.pet);
    this.depth = (opts.pet && typeof opts.pet.depth === "number")
      ? clamp(opts.pet.depth, 0.05, 0.95)
      : (typeof opts.depth === "number" ? clamp(opts.depth, 0.05, 0.95) : this.personality.preferredDepth);
    if (opts.pet) opts.pet.depth = this.depth;

    var b = this.getBounds();
    this.x = lerp(b.minX + 80, b.maxX - 80, Math.random());
    this.y = lerp(b.minY + 40, b.maxY - 60, Math.random());
    this.facing = Math.random() < 0.5 ? "left" : "right";
    this.state = this.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT;

    this.vx = (this.facing === "left" ? -1 : 1) * this.behavior.baseSpeed * 0.6;
    this.vy = 0;
    this.tilt = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.speedVariance = this.personality.preferredSpeedMul;

    this.target = null;
    this._eatingFood = null;
    this._turnLockUntil = 0;
    this._now = 0;

    // Anti-Stuck & Pursuit telemetry
    this.blacklist = Object.create(null); // foodId -> expireTimestamp
    this.pursuit = {
      targetId: null,
      startTime: 0,
      lastProgressTime: 0,
      bestDist: 1e9,
      consecutiveTurns: 0,
      retries: 0,
      repositionUntil: 0,
      repositionX: 0,
      repositionY: 0,
      desiredBodyX: this.x,
      desiredBodyY: this.y,
      lastDist: 0,
      lastCancelReason: ""
    };
    this.debugLog = [];

    this.goalX = this.x;
    this.goalY = this.y;
    this.goalTimer = 0;
    this.idleTimer = 0;
    this.len = 120;

    this.assetBundle = null;
    this.animator = null;
    this._pickNextGoal();
  }

  SpriteFish.prototype._transitionTo = function (newState, reason) {
    if (this.state === newState) return;
    var entry = "[" + formatTimeStamp() + "] " + this.state + " -> " + newState + (reason ? " (" + reason + ")" : "");
    this.debugLog.push(entry);
    if (this.debugLog.length > 40) this.debugLog.shift();
    this.state = newState;
  };

  SpriteFish.prototype.isFoodBlacklisted = function (foodId) {
    if (!foodId) return false;
    var exp = this.blacklist[foodId];
    if (!exp) return false;
    if (this._now >= exp) {
      delete this.blacklist[foodId];
      return false;
    }
    return true;
  };

  SpriteFish.prototype._resetPursuit = function (food) {
    this.pursuit.targetId = food ? food.id : null;
    this.pursuit.startTime = this._now;
    this.pursuit.lastProgressTime = this._now;
    this.pursuit.bestDist = 1e9;
    this.pursuit.consecutiveTurns = 0;
    this.pursuit.retries = 0;
    this.pursuit.repositionUntil = 0;
    this.pursuit.lastDist = 0;
  };

  SpriteFish.prototype._abortTarget = function (reason, blacklistSeconds) {
    var f = this.target;
    if (f) {
      if (f.owner === this) f.owner = null;
      if (f.state === "reserved") f.state = "available";
      if (blacklistSeconds && f.id) {
        this.blacklist[f.id] = this._now + blacklistSeconds;
      }
    }
    this.target = null;
    this.pursuit.targetId = null;
    this.pursuit.repositionUntil = 0;
    this.pursuit.lastCancelReason = reason || "cancelled";
    this._transitionTo(this.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT, reason);
    this._pickNextGoal();
  };

  SpriteFish.prototype.attachAssets = function (bundle) {
    var self = this;
    this.assetBundle = bundle;
    this.animator = new SpriteAnimator(bundle);
    this.animator.onEvent = function (evName) {
      if (evName === "foodConsumed" && self._eatingFood) {
        var food = self._eatingFood;
        self._eatingFood = null;
        if (typeof self.onConsumeFood === "function") {
          self.onConsumeFood(self, food);
        }
      }
    };
    this.animator.onComplete = function (animKey) {
      if (animKey === "turn_left_to_right") {
        self.facing = "right";
        self._turnLockUntil = self._now + 0.55;
        if (self.target && !self.target._removed && self.target.state !== "consumed" && self.target.state !== "expired") {
          self._transitionTo(STATES.SEEK_FOOD, "turn_right_done");
          self.animator.play("swim_right", { speedMul: 1.0 });
        } else {
          self._transitionTo(STATES.SWIM_RIGHT, "turn_right_done");
          self.animator.play("swim_right", { speedMul: 1.0 });
        }
      } else if (animKey === "turn_right_to_left") {
        self.facing = "left";
        self._turnLockUntil = self._now + 0.55;
        if (self.target && !self.target._removed && self.target.state !== "consumed" && self.target.state !== "expired") {
          self._transitionTo(STATES.SEEK_FOOD, "turn_left_done");
          self.animator.play("swim_left", { speedMul: 1.0 });
        } else {
          self._transitionTo(STATES.SWIM_LEFT, "turn_left_done");
          self.animator.play("swim_left", { speedMul: 1.0 });
        }
      } else if (animKey === "eat_left" || animKey === "eat_right") {
        self._eatingFood = null;
        self.target = null;
        self.pursuit.targetId = null;
        self.pursuit.repositionUntil = 0;
        var nextSwim = self.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT;
        self._transitionTo(nextSwim, "eat_complete");
        self.animator.play(self.facing === "left" ? "swim_left" : "swim_right", { speedMul: 1.0 });
        self._pickNextGoal();
      }
    };
    this.animator.play(this.facing === "left" ? "swim_left" : "swim_right");
  };

  SpriteFish.prototype.isBusyAnimation = function () {
    return this.state === STATES.TURN_LEFT ||
      this.state === STATES.TURN_RIGHT ||
      this.state === STATES.EAT_LEFT ||
      this.state === STATES.EAT_RIGHT;
  };

  SpriteFish.prototype.swapSpeciesAssets = function (speciesId, bundle, newBehavior, opts) {
    opts = opts || {};
    this.speciesId = speciesId;
    if (newBehavior) {
      this.behavior = Object.assign({}, this.behavior, newBehavior);
    }
    if (typeof opts.tint !== "undefined") {
      this.tint = opts.tint;
    }
    if (typeof opts.tintProfile !== "undefined") {
      this.tintProfile = opts.tintProfile;
    }
    if (typeof opts.fromRatio === "number" && typeof opts.toRatio === "number" && opts.duration > 0) {
      this._sizeTween = {
        fromRatio: opts.fromRatio,
        toRatio: opts.toRatio,
        elapsed: 0,
        duration: opts.duration
      };
    }
    this.attachAssets(bundle);
    var swimState = this.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT;
    this._transitionTo(swimState, "maturation_swap");
    this.animator.play(this.facing === "left" ? "swim_left" : "swim_right", { restart: true, speedMul: 1.0 });
  };

  SpriteFish.prototype._computeDrawScale = function (bounds) {
    if (!this.assetBundle) return { scale: 0.25, visualW: 120, visualH: 85 };
    var cfg = this.assetBundle.config;
    var fw = cfg.frameSize ? cfg.frameSize.w : 544;
    var fh = cfg.frameSize ? cfg.frameSize.h : 384;
    var ratio = 1.0;
    if (this._sizeTween) {
      var u = clamp(this._sizeTween.elapsed / this._sizeTween.duration, 0, 1);
      var ease = 1 - Math.pow(1 - u, 3);
      ratio = lerp(this._sizeTween.fromRatio, this._sizeTween.toRatio, ease);
    } else if (this.getGrowthScaleRatio) {
      ratio = clamp(this.getGrowthScaleRatio(this.pet, this), 0.15, 2.0);
    }
    var baseAdultLen = clamp(bounds.width * this.behavior.widthFraction, this.behavior.minWidthPx, this.behavior.maxWidthPx);
    var depthScale = 0.94 + this.depth * 0.12; // delicate +/-6% depth parallax (<=10%)
    var targetVisualLen = baseAdultLen * ratio * depthScale;
    var scale = targetVisualLen / (fw * this.behavior.bodyFillRatio);
    this.len = targetVisualLen;
    return {
      scale: scale,
      visualW: fw * scale,
      visualH: fh * scale
    };
  };

  SpriteFish.prototype._getNominalMouthOffset = function (facing, dims) {
    var nom = (this.assetBundle && this.assetBundle.nominalMouth && this.assetBundle.nominalMouth[facing])
      ? this.assetBundle.nominalMouth[facing]
      : { dx: facing === "left" ? -170 : 170, dy: 8 };
    return {
      dx: nom.dx * dims.scale,
      dy: nom.dy * dims.scale
    };
  };

  SpriteFish.prototype.getMouthWorldPos = function (bounds) {
    if (!this.animator) return { x: this.x, y: this.y };
    var info = this.animator.getCurrentFrame();
    if (!info || !info.frame || !info.frame.mouth) return { x: this.x, y: this.y };
    var cfg = this.assetBundle.config;
    var ax = cfg.anchor ? cfg.anchor.x : info.frame.w * 0.5;
    var ay = cfg.anchor ? cfg.anchor.y : info.frame.h * 0.5;
    var dims = this._computeDrawScale(bounds);
    var lx = (info.frame.mouth[0] - ax) * dims.scale;
    var ly = (info.frame.mouth[1] - ay) * dims.scale;
    var cos = Math.cos(this.tilt);
    var sin = Math.sin(this.tilt);
    return {
      x: this.x + lx * cos - ly * sin,
      y: this.y + lx * sin + ly * cos
    };
  };

  SpriteFish.prototype._pickNextGoal = function () {
    var b = this.getBounds();
    var dims = this._computeDrawScale(b);
    var padX = dims.visualW * 0.52 + 18;
    var padTop = dims.visualH * 0.40 + 10;
    var padBot = dims.visualH * 0.40 + 10;
    var minX = b.minX + padX;
    var maxX = Math.max(minX + 20, b.maxX - padX);
    var minY = b.minY + padTop;
    var maxY = Math.max(minY + 20, b.maxY - padBot);

    var spanX = maxX - minX;
    var reverseChance = this.personality ? this.personality.turnFrequency : 0.28;
    var dir = Math.random() < (1 - reverseChance) ? (this.facing === "left" ? -1 : 1) : (this.facing === "left" ? 1 : -1);
    var stepX = spanX * (0.22 + Math.random() * 0.42) * dir;
    this.goalX = clamp(this.x + stepX, minX, maxX);
    if (Math.abs(this.goalX - this.x) < 40) {
      this.goalX = this.x < (minX + maxX) * 0.5 ? maxX - Math.random() * spanX * 0.25 : minX + Math.random() * spanX * 0.25;
    }
    var varMul = this.personality ? this.personality.trajectoryVariance : 1.0;
    this.goalY = clamp(this.y + (Math.random() - 0.5) * (maxY - minY) * 0.65 * varMul, minY, maxY);
    var baseDur = this.personality ? this.personality.calmSwimDuration : 3.2;
    this.goalTimer = baseDur * (0.75 + Math.random() * 0.55);
    this.speedVariance = (this.personality ? this.personality.preferredSpeedMul : 1.0) * (0.94 + Math.random() * 0.12);
  };

  SpriteFish.prototype._startTurn = function (toFacing, reason) {
    if (this.state === STATES.TURN_LEFT || this.state === STATES.TURN_RIGHT) return false;
    if (this.state === STATES.EAT_LEFT || this.state === STATES.EAT_RIGHT) return false;
    if (this.facing === toFacing) return false;
    if (this._now < this._turnLockUntil) return false;

    if (this.facing === "left" && toFacing === "right") {
      this._transitionTo(STATES.TURN_RIGHT, reason || "turn_right");
      this.animator.play("turn_left_to_right", { restart: true, speedMul: 1.0 });
      return true;
    }
    if (this.facing === "right" && toFacing === "left") {
      this._transitionTo(STATES.TURN_LEFT, reason || "turn_left");
      this.animator.play("turn_right_to_left", { restart: true, speedMul: 1.0 });
      return true;
    }
    return false;
  };

  SpriteFish.prototype._planReposition = function (food, bounds, minX, maxX, minY, maxY, dims) {
    // Swim away along current facing (or toward open center if near wall) to create clean approach room
    var dirSign = this.facing === "left" ? -1 : 1;
    var offset = Math.max(42, this.len * 0.90);
    var rx = food.x - dirSign * offset;
    if (rx < minX + 10 || rx > maxX - 10) {
      // Near wall: pick opposite side of food toward aquarium center
      rx = food.x + (food.x < (minX + maxX) * 0.5 ? offset : -offset);
    }
    rx = clamp(rx, minX, maxX);
    var ry = clamp(food.y + (food.y < (minY + maxY) * 0.5 ? dims.visualH * 0.35 : -dims.visualH * 0.35), minY, maxY);
    this.pursuit.repositionX = rx;
    this.pursuit.repositionY = ry;
    this.pursuit.repositionUntil = this._now + 0.95;
  };

  SpriteFish.prototype.update = function (dt, t) {
    if (!this.animator) return;
    this._now = t;
    if (this._sizeTween) {
      this._sizeTween.elapsed += dt;
      if (this._sizeTween.elapsed >= this._sizeTween.duration) {
        this._sizeTween = null;
      }
    }

    var bounds = this.getBounds();
    var dims = this._computeDrawScale(bounds);
    var padX = dims.visualW * 0.48 + 12;
    var padTop = dims.visualH * 0.36 + 8;
    var padBot = dims.visualH * 0.38 + 8;
    var minX = bounds.minX + padX;
    var maxX = Math.max(minX + 10, bounds.maxX - padX);
    var minY = bounds.minY + padTop;
    var maxY = Math.max(minY + 10, bounds.maxY - padBot);

    var isTurning = this.state === STATES.TURN_LEFT || this.state === STATES.TURN_RIGHT;
    var isEating = this.state === STATES.EAT_LEFT || this.state === STATES.EAT_RIGHT;

    // Validate target (never drop during EAT_*)
    if (this.target && !isEating && (this.target._removed || this.target.state === "consumed" || this.target.state === "expired")) {
      this._abortTarget("target_gone", 0);
    }

    // Track new target acquisition
    if (this.target && this.pursuit.targetId !== this.target.id) {
      this._resetPursuit(this.target);
    }

    // Allow deeper reach toward sand and higher toward surface while seeking/eating
    if (this.target || isEating) {
      minY = bounds.minY + dims.visualH * 0.24;
      maxY = Math.max(minY + 10, bounds.maxY + 14 - dims.visualH * 0.14);
    }

    var desiredVx = 0;
    var desiredVy = 0;
    var animSpeedMul = 1.0;

    if (isEating) {
      if (this._eatingFood && !this._eatingFood._removed) {
        var eatMouth = this.getMouthWorldPos(bounds);
        var edx = this._eatingFood.x - eatMouth.x;
        var edy = this._eatingFood.y - eatMouth.y;
        this.x = clamp(this.x + clamp(edx, -4, 4) * clamp(dt * 8, 0, 1), minX, maxX);
        this.y = clamp(this.y + clamp(edy, -4, 4) * clamp(dt * 8, 0, 1), minY, maxY);
      }
      this.vx = lerp(this.vx, 0, clamp(dt * 8.0, 0, 1));
      this.vy = lerp(this.vy, 0, clamp(dt * 8.0, 0, 1));
      this.tilt = lerp(this.tilt, 0, clamp(dt * 6.0, 0, 1));
    } else if (isTurning) {
      // Never interrupt an active turn animation
      this.vx = lerp(this.vx, 0, clamp(dt * this.behavior.turnBrake, 0, 1));
      this.vy = lerp(this.vy, 0, clamp(dt * this.behavior.turnBrake, 0, 1));
      this.tilt = lerp(this.tilt, 0, clamp(dt * 6.0, 0, 1));
    } else if (this.target) {
      if (this.state !== STATES.SEEK_FOOD) {
        this._transitionTo(STATES.SEEK_FOOD, "food_acquired");
      }

      var actualMouth = this.getMouthWorldPos(bounds);
      var mouthDist = Math.hypot(this.target.x - actualMouth.x, this.target.y - actualMouth.y);
      this.pursuit.lastDist = mouthDist;

      // Capture check uses actual per-frame mouth coordinates scaled to fish size
      var captureDist = clamp(this.len * 0.22, 12, 26);
      if (mouthDist <= captureDist) {
        this._eatingFood = this.target;
        this._eatingFood.state = "eating";
        var eatState = this.facing === "left" ? STATES.EAT_LEFT : STATES.EAT_RIGHT;
        this._transitionTo(eatState, "mouth_capture");
        this.animator.play(this.facing === "left" ? "eat_left" : "eat_right", { restart: true, speedMul: 1.0 });
        this.animator.update(dt);
        return;
      }

      // Anti-Stuck progress monitoring
      if (mouthDist < this.pursuit.bestDist - 6) {
        this.pursuit.bestDist = mouthDist;
        this.pursuit.lastProgressTime = this._now;
      }

      var stalled = (this._now - this.pursuit.lastProgressTime) > this.behavior.antiStuckTimeout;
      var tooManyTurns = this.pursuit.consecutiveTurns >= this.behavior.maxConsecutiveTurns;

      if (stalled || tooManyTurns) {
        if (this.pursuit.retries < 1) {
          this.pursuit.retries += 1;
          this.pursuit.consecutiveTurns = 0;
          this.pursuit.lastProgressTime = this._now;
          this.pursuit.bestDist = mouthDist;
          this._planReposition(this.target, bounds, minX, maxX, minY, maxY, dims);
        } else {
          this._abortTarget(tooManyTurns ? "anti_stuck_turns" : "anti_stuck_no_progress", this.behavior.blacklistDuration);
          this.animator.update(dt);
          return;
        }
      }

      // Reposition phase (creates clean approach room when food is overhead/underneath/too close)
      if (this._now < this.pursuit.repositionUntil) {
        var rdx = this.pursuit.repositionX - this.x;
        var rdy = this.pursuit.repositionY - this.y;
        var rDist = Math.hypot(rdx, rdy) || 1;
        this.pursuit.desiredBodyX = this.pursuit.repositionX;
        this.pursuit.desiredBodyY = this.pursuit.repositionY;
        var rSpd = this.behavior.baseSpeed * 1.15;
        desiredVx = (rdx / rDist) * rSpd;
        desiredVy = (rdy / rDist) * rSpd;
        animSpeedMul = 1.05;
        this.animator.play(this.facing === "left" ? "swim_left" : "swim_right", { speedMul: animSpeedMul });
        if (rDist < clamp(this.len * 0.16, 10, 20)) this.pursuit.repositionUntil = 0;
      } else {
        // Stable Mouth-Based Navigation: choose approach side relative to body center with size-proportional deadzone
        var bodyDx = this.target.x - this.x;
        var bodyDist = Math.hypot(bodyDx, this.target.y - this.y);
        var approachDeadzone = Math.max(16, this.len * 0.42);

        if (Math.abs(bodyDx) > approachDeadzone) {
          var desiredFacing = bodyDx > 0 ? "right" : "left";
          if (desiredFacing !== this.facing) {
            if (this._startTurn(desiredFacing, "approach_side")) {
              this.pursuit.consecutiveTurns += 1;
              this.animator.update(dt);
              return;
            }
          }
        } else if (bodyDist < this.len * 0.55 && mouthDist > captureDist * 1.3) {
          // Food is directly above/below/inside body zone -> back off slightly along current facing instead of flipping!
          this._planReposition(this.target, bounds, minX, maxX, minY, maxY, dims);
          this.animator.update(dt);
          return;
        }

        // Compute desired body center to bring nominal mouth onto food
        var nom = this._getNominalMouthOffset(this.facing, dims);
        var targetBodyX = clamp(this.target.x - nom.dx, minX, maxX);
        var targetBodyY = clamp(this.target.y - nom.dy, minY, maxY);
        this.pursuit.desiredBodyX = targetBodyX;
        this.pursuit.desiredBodyY = targetBodyY;

        var bx = targetBodyX - this.x;
        var by = targetBodyY - this.y;
        var bDist = Math.hypot(bx, by) || 0.001;

        var seekMax = this.behavior.baseSpeed * this.behavior.seekSpeedMul;
        var arriveFactor = clamp(bDist / (this.len * 0.65), 0.24, 1.0);
        var speed = seekMax * arriveFactor;
        desiredVx = (bx / bDist) * speed;
        desiredVy = (by / bDist) * speed;
        animSpeedMul = lerp(0.95, 1.25, arriveFactor);
        this.animator.play(this.facing === "left" ? "swim_left" : "swim_right", { speedMul: animSpeedMul });
      }
    } else if (this.state === STATES.IDLE) {
      this.idleTimer -= dt;
      desiredVx = (this.facing === "left" ? -1 : 1) * 4;
      desiredVy = Math.sin(t * 1.4 + this.phase) * 5;
      animSpeedMul = 0.68;
      this.animator.play(this.facing === "left" ? "swim_left" : "swim_right", { speedMul: animSpeedMul });
      if (this.idleTimer <= 0) {
        this._pickNextGoal();
        this._transitionTo(this.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT, "idle_end");
      }
    } else {
      // Free natural swimming
      this.goalTimer -= dt;
      var gx = this.goalX - this.x;
      var gy = this.goalY - this.y;
      var gDist = Math.hypot(gx, gy);

      if (this.goalTimer <= 0 || gDist < 26) {
        if (Math.random() < this.behavior.idleChance) {
          this._transitionTo(STATES.IDLE, "wander_pause");
          this.idleTimer = 1.1 + Math.random() * 1.7;
        } else {
          this._pickNextGoal();
        }
      }

      if (this.state !== STATES.IDLE) {
        if (Math.abs(gx) > Math.max(14, this.len * 0.22)) {
          var wantFacing = gx > 0 ? "right" : "left";
          if (wantFacing !== this.facing) {
            if (this._startTurn(wantFacing, "wander_turn")) {
              this.animator.update(dt);
              return;
            }
          }
        }
        var cruise = this.behavior.baseSpeed * this.speedVariance * (0.85 + 0.15 * Math.sin(t * 0.9 + this.phase));
        var slowDown = clamp(gDist / 90, 0.35, 1.0);
        var spd = cruise * slowDown;
        var inv = 1 / Math.max(gDist, 1);
        desiredVx = gx * inv * spd;
        desiredVy = gy * inv * spd + Math.sin(t * 1.1 + this.phase) * 7;
        animSpeedMul = lerp(0.82, 1.10, slowDown);
        this._transitionTo(this.facing === "left" ? STATES.SWIM_LEFT : STATES.SWIM_RIGHT, "wander_swim");
        this.animator.play(this.facing === "left" ? "swim_left" : "swim_right", { speedMul: animSpeedMul });
      }
    }

    if (!isTurning && !isEating) {
      // Soft spatial separation & predictive head-on avoidance
      var steer = FishInteractionSystem.computeSteering(this, bounds, dt);
      if (steer.vx || steer.vy) {
        var weight = this.target ? 0.22 : 1.0;
        desiredVx += steer.vx * weight;
        desiredVy += steer.vy * weight;
      }
      if (this.personality) {
        this.depth = clamp(lerp(this.depth, this.personality.preferredDepth, clamp(dt * 0.12, 0, 1)) + steer.dDepth, 0.05, 0.95);
        if (this.pet) this.pet.depth = this.depth;
      }

      var blend = clamp(dt * this.behavior.accel, 0, 1);
      this.vx = lerp(this.vx, desiredVx, blend);
      this.vy = lerp(this.vy, desiredVy, blend);

      var horizRef = Math.max(Math.abs(this.vx), Math.max(20, this.behavior.baseSpeed * 0.5));
      var targetTilt = Math.atan2(this.vy, horizRef);
      if (this.facing === "left") targetTilt = -targetTilt;
      targetTilt = clamp(targetTilt, -this.behavior.maxPitchRad, this.behavior.maxPitchRad);
      this.tilt = lerp(this.tilt, targetTilt, clamp(dt * 5.0, 0, 1));
    }

    this.x = clamp(this.x + this.vx * dt, minX, maxX);
    this.y = clamp(this.y + this.vy * dt, minY, maxY);

    if (typeof this.onSpawnBubble === "function" && Math.random() < dt * 0.35) {
      var mPos = this.getMouthWorldPos(bounds);
      this.onSpawnBubble(mPos.x, mPos.y - 4);
    }

    this.animator.update(dt);
  };

  SpriteFish.prototype.draw = function (ctx, bounds) {
    if (!this.animator) return;
    var info = this.animator.getCurrentFrame();
    if (!info || !info.sheet || !info.sheet.complete || !info.sheet.naturalWidth) return;

    var cfg = this.assetBundle.config;
    var f = info.frame;
    var ax = cfg.anchor ? cfg.anchor.x : f.w * 0.5;
    var ay = cfg.anchor ? cfg.anchor.y : f.h * 0.5;
    var dims = this._computeDrawScale(bounds);

    var drawSource = info.sheet;
    if (this.tintProfile) {
      drawSource = FishColorSystem.getTintedSheet(info.sheet, this.speciesId + ":" + info.anim.spriteSheet, this.tintProfile);
    }

    ctx.save();
    if (!this.tintProfile && this.tint && "filter" in ctx) {
      if (typeof this.tint === "string") {
        ctx.filter = this.tint;
      } else if (typeof this.tint === "object") {
        var parts = [];
        if (typeof this.tint.hue === "number") parts.push("hue-rotate(" + this.tint.hue + "deg)");
        if (typeof this.tint.saturate === "number") parts.push("saturate(" + this.tint.saturate + ")");
        if (typeof this.tint.brightness === "number") parts.push("brightness(" + this.tint.brightness + ")");
        if (parts.length) ctx.filter = parts.join(" ");
      }
    }
    ctx.translate(this.x, this.y);
    ctx.rotate(this.tilt);
    ctx.scale(dims.scale, dims.scale);
    ctx.drawImage(drawSource, f.x, f.y, f.w, f.h, -ax, -ay, f.w, f.h);
    ctx.restore();

    if (FishEngine.DEBUG) {
      this._drawDebug(ctx, bounds);
    }
  };

  SpriteFish.prototype._drawDebug = function (ctx, bounds) {
    var m = this.getMouthWorldPos(bounds);
    ctx.save();
    // Body center
    ctx.strokeStyle = "#00e676";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 6, 0, Math.PI * 2);
    ctx.stroke();

    // Actual mouth
    ctx.fillStyle = "#ff5252";
    ctx.beginPath();
    ctx.arc(m.x, m.y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Desired body pos & target line
    if (this.target) {
      ctx.strokeStyle = "#00e5ff";
      ctx.beginPath();
      ctx.moveTo(this.pursuit.desiredBodyX - 6, this.pursuit.desiredBodyY);
      ctx.lineTo(this.pursuit.desiredBodyX + 6, this.pursuit.desiredBodyY);
      ctx.moveTo(this.pursuit.desiredBodyX, this.pursuit.desiredBodyY - 6);
      ctx.lineTo(this.pursuit.desiredBodyX, this.pursuit.desiredBodyY + 6);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255,235,59,0.85)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(this.target.x, this.target.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Telemetry box
    var lines = [
      "ID: " + this.id + " | FSM: " + this.state + " (" + this.facing + ")",
      "Sat: " + (this.pet ? this.pet.sat.toFixed(1) : "?") + "% | Body: (" + Math.round(this.x) + "," + Math.round(this.y) + ") | Mouth: (" + Math.round(m.x) + "," + Math.round(m.y) + ")",
      "Target: " + (this.target ? ("#" + this.target.id + " d=" + Math.round(this.pursuit.lastDist) + "px t=" + (this._now - this.pursuit.startTime).toFixed(1) + "s") : "none"),
      "Desired: (" + Math.round(this.pursuit.desiredBodyX) + "," + Math.round(this.pursuit.desiredBodyY) + ") | Retries: " + this.pursuit.retries + " | Turns: " + this.pursuit.consecutiveTurns,
      "Cancel: " + (this.pursuit.lastCancelReason || "-")
    ];
    var bx = 14, by = 92;
    ctx.fillStyle = "rgba(6, 18, 30, 0.82)";
    ctx.fillRect(bx, by, 410, 18 + lines.length * 16 + Math.min(5, this.debugLog.length) * 14);
    ctx.font = "12px monospace";
    ctx.fillStyle = "#80ffdb";
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + 8, by + 16 + i * 16);
    }
    ctx.fillStyle = "#cbd5e1";
    var recent = this.debugLog.slice(-5);
    for (var j = 0; j < recent.length; j++) {
      ctx.fillText(recent[j], bx + 8, by + 16 + (lines.length + j) * 14);
    }
    ctx.restore();
  };

  /* ==================== FISH INTERACTION SYSTEM (Spatial Grid, Separation, Avoidance, Depth) ==================== */
  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
  }

  var FishInteractionSystem = {
    cellSize: 150,
    _grid: new Map(),
    _activeFishes: [],

    initPersonality: function (id, pet) {
      if (pet && pet.personality) return pet.personality;
      var s1 = hashString(String(id) + "_spd");
      var s2 = hashString(String(id) + "_dep");
      var s3 = hashString(String(id) + "_dur");
      var s4 = hashString(String(id) + "_trn");
      var s5 = hashString(String(id) + "_var");
      var p = {
        preferredSpeedMul: +(0.86 + s1 * 0.32).toFixed(3),
        preferredDepth: +(0.15 + s2 * 0.70).toFixed(3),
        calmSwimDuration: +(2.4 + s3 * 3.4).toFixed(2),
        turnFrequency: +(0.18 + s4 * 0.24).toFixed(3),
        trajectoryVariance: +(0.78 + s5 * 0.48).toFixed(3)
      };
      if (pet) pet.personality = p;
      return p;
    },

    prepareFrame: function (fishes) {
      this._grid.clear();
      this._activeFishes = fishes || [];
      var cs = this.cellSize;
      for (var i = 0; i < this._activeFishes.length; i++) {
        var f = this._activeFishes[i];
        var cx = Math.floor(f.x / cs);
        var cy = Math.floor(f.y / cs);
        var key = cx + "," + cy;
        var bucket = this._grid.get(key);
        if (!bucket) {
          bucket = [];
          this._grid.set(key, bucket);
        }
        bucket.push(f);
      }
    },

    computeSteering: function (fish, bounds, dt) {
      var out = { vx: 0, vy: 0, dDepth: 0 };
      if (!this._activeFishes || this._activeFishes.length < 2) return out;

      var cs = this.cellSize;
      var cx = Math.floor(fish.x / cs);
      var cy = Math.floor(fish.y / cs);
      var maxSpeed = fish.behavior.baseSpeed;
      var sx = 0, sy = 0, dDep = 0;

      for (var ox = -1; ox <= 1; ox++) {
        for (var oy = -1; oy <= 1; oy++) {
          var bucket = this._grid.get((cx + ox) + "," + (cy + oy));
          if (!bucket) continue;
          for (var i = 0; i < bucket.length; i++) {
            var other = bucket[i];
            if (other === fish) continue;

            var depthDiff = Math.abs(fish.depth - other.depth);
            var depthWeight = clamp(1 - depthDiff / 0.28, 0, 1);
            if (depthWeight <= 0.02) continue;

            var dx = fish.x - other.x;
            var dy = fish.y - other.y;
            var distSq = dx * dx + dy * dy;
            var rSum = (fish.len + other.len) * 0.5;
            var avoidDist = Math.max(85, rSum * 1.85);
            if (distSq > avoidDist * avoidDist) continue;

            var dist = Math.sqrt(distSq) || 0.001;
            var nx = dx / dist;
            var ny = dy / dist;
            var sepDist = Math.max(46, rSum * 1.15);

            // 1. Soft spatial separation
            if (dist < sepDist) {
              var sepFactor = (1 - dist / sepDist) * depthWeight;
              sx += nx * maxSpeed * 0.72 * sepFactor;
              sy += ny * maxSpeed * 0.85 * sepFactor;
            }

            // 2. Predictive head-on avoidance with asymmetric tie-breaking
            var rvx = fish.vx - other.vx;
            var rvy = fish.vy - other.vy;
            var relDot = dx * rvx + dy * rvy;
            if (relDot < 0) {
              var relSpeedSq = rvx * rvx + rvy * rvy;
              if (relSpeedSq > 25) {
                var ttc = clamp(-relDot / relSpeedSq, 0, 1.35);
                var pdx = dx + rvx * ttc;
                var pdy = dy + rvy * ttc;
                var predDist = Math.hypot(pdx, pdy);
                if (predDist < sepDist * 0.95) {
                  var avoidW = (1 - predDist / (sepDist * 0.95)) * depthWeight;
                  var sign = Math.abs(fish.y - other.y) > 4
                    ? (fish.y < other.y ? -1 : 1)
                    : (fish.id < other.id ? -1 : 1);
                  sy += sign * maxSpeed * 0.88 * avoidW;
                  // Gentle depth slip when nearly co-planar
                  if (depthDiff < 0.10) {
                    var dSign = fish.id < other.id ? -1 : 1;
                    dDep += dSign * 0.035 * dt * avoidW;
                  }
                }
              }
            }
          }
        }
      }

      var mag = Math.hypot(sx, sy);
      var maxSteer = maxSpeed * 0.85;
      if (mag > maxSteer) {
        sx = (sx / mag) * maxSteer;
        sy = (sy / mag) * maxSteer;
      }
      out.vx = sx;
      out.vy = sy;
      out.dDepth = dDep;
      return out;
    }
  };

  var FishEngine = {
    DEBUG: false,
    setDebug: function (v) { this.DEBUG = !!v; },
    STATES: STATES,
    FishAssetRegistry: FishAssetRegistry,
    FishColorSystem: FishColorSystem,
    FishInteractionSystem: FishInteractionSystem,
    SpriteAnimator: SpriteAnimator,
    SpriteFish: SpriteFish
  };

  global.FishColorSystem = FishColorSystem;
  global.FishEngine = FishEngine;
})(window);
