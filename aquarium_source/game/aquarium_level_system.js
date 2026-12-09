(function(global){
  "use strict";

  var LEVEL_CONFIG = {
    startLevel: 1,
    startXp: 0,
    maxLevel: 50,
    baseCapacity: 6,
    capacityStepLevels: 5,
    capacityStepBonus: 2,
    xpBase: 100,
    xpGrowthFactor: 1.12,
    xpRoundStep: 10,
    xpRewards: {
      feedEat: 2,
      petFish: 1,
      babyMature: 50,
      newSpecies: 100,
      buyPlant: 10,
      buyDecor: 15
    },
    xpForNextLevel: function(level){
      var lvl = Math.max(1, Math.floor(Number(level) || 1));
      if(lvl >= LEVEL_CONFIG.maxLevel) return 0;
      return Math.round((LEVEL_CONFIG.xpBase * Math.pow(LEVEL_CONFIG.xpGrowthFactor, lvl - 1)) / LEVEL_CONFIG.xpRoundStep) * LEVEL_CONFIG.xpRoundStep;
    },
    capacityForLevel: function(level){
      var lvl = Math.max(1, Math.min(LEVEL_CONFIG.maxLevel, Math.floor(Number(level) || 1)));
      return LEVEL_CONFIG.baseCapacity + Math.floor((lvl - 1) / LEVEL_CONFIG.capacityStepLevels) * LEVEL_CONFIG.capacityStepBonus;
    },
    getLevelReward: function(newLevel){
      var lvl = Math.max(2, Math.floor(Number(newLevel) || 2));
      return {
        coins: 50 + lvl * 10
      };
    },
    // Будущие ограничения товаров и видов рыб по уровню
    unlocks: {
      species: {},
      items: {}
    }
  };

  var listeners = [];

  function toSafeInt(val, fallback, minVal, maxVal){
    var n = Number(val);
    if(!Number.isFinite(n)) n = fallback;
    n = Math.floor(n);
    if(typeof minVal === "number" && n < minVal) n = minVal;
    if(typeof maxVal === "number" && n > maxVal) n = maxVal;
    return n;
  }

  function toSafeNonNegNumber(val, fallback){
    var n = Number(val);
    if(!Number.isFinite(n) || n < 0) return fallback;
    return n;
  }

  function getCapacity(s){
    if(!s) return LEVEL_CONFIG.baseCapacity;
    var levelCap = LEVEL_CONFIG.capacityForLevel(s.level || LEVEL_CONFIG.startLevel);
    var purchased = toSafeInt(s.purchasedSlots, 0, 0);
    return levelCap + purchased;
  }

  function syncCapacity(s){
    if(!s) return LEVEL_CONFIG.baseCapacity;
    var cap = getCapacity(s);
    s.slots = cap;
    return cap;
  }

  function ensureState(s){
    if(!s || typeof s !== "object") return s;

    var isMigration = !s._levelSystemV1;
    if(isMigration){
      // Сохраняем ранее купленные в магазине слоты сверх базовой вместимости 6
      var prevSlots = toSafeInt(s.slots, LEVEL_CONFIG.baseCapacity, LEVEL_CONFIG.baseCapacity);
      if(typeof s.purchasedSlots !== "number"){
        s.purchasedSlots = Math.max(0, prevSlots - LEVEL_CONFIG.baseCapacity);
      }
      if(!s.xpAwardedEvents || typeof s.xpAwardedEvents !== "object"){
        s.xpAwardedEvents = {};
      }
      // Уже открытые в старом сохранении виды не начисляют повторный бонус, но фиксируются
      if(s.coll && typeof s.coll === "object"){
        Object.keys(s.coll).forEach(function(spId){
          if(s.coll[spId]) s.xpAwardedEvents["species:" + spId] = true;
        });
      }
      // Уже взрослые питомцы в старом сохранении помечаются как уже получившие/прошедшие взросление
      if(Array.isArray(s.pets)){
        s.pets.forEach(function(p){
          if(p && p.id && (p.lifeStage === "adult" || p.growth >= 100)){
            s.xpAwardedEvents["mature:" + p.id] = true;
          }
        });
      }
      s._levelSystemV1 = true;
    }

    s.level = toSafeInt(s.level, LEVEL_CONFIG.startLevel, LEVEL_CONFIG.startLevel, LEVEL_CONFIG.maxLevel);
    s.purchasedSlots = toSafeInt(s.purchasedSlots, 0, 0);
    s.totalXp = toSafeNonNegNumber(s.totalXp, 0);

    if(!s.xpAwardedEvents || typeof s.xpAwardedEvents !== "object") s.xpAwardedEvents = {};
    if(!s.xpRewardedLevels || typeof s.xpRewardedLevels !== "object") s.xpRewardedLevels = {};

    if(s.level >= LEVEL_CONFIG.maxLevel){
      s.level = LEVEL_CONFIG.maxLevel;
      s.xp = 0;
      s.xpMax = 0;
    }else{
      s.xpMax = LEVEL_CONFIG.xpForNextLevel(s.level);
      s.xp = toSafeNonNegNumber(s.xp, LEVEL_CONFIG.startXp);
      if(s.xp >= s.xpMax){
        // Защита от застрявшего переполнения при повреждении сохранения
        s.xp = Math.max(0, s.xpMax - 1);
      }
    }

    if(!Number.isFinite(Number(s.coins)) || Number(s.coins) < 0){
      s.coins = 0;
    }

    syncCapacity(s);
    return s;
  }

  function emit(payload){
    for(var i = 0; i < listeners.length; i++){
      try{ listeners[i](payload, sRefLast); }catch(_){}
    }
  }
  var sRefLast = null;

  function addXp(s, amount, reason, opts){
    if(!s) return { added: 0, invalid: true };
    ensureState(s);
    sRefLast = s;

    var gain = Number(amount);
    if(!Number.isFinite(gain) || gain <= 0){
      return { added: 0, invalid: true, level: s.level, xp: s.xp, xpMax: s.xpMax, totalXp: s.totalXp };
    }
    gain = Math.round(gain);
    if(gain <= 0){
      return { added: 0, invalid: true, level: s.level, xp: s.xp, xpMax: s.xpMax, totalXp: s.totalXp };
    }

    opts = opts || {};
    var eventKey = opts.eventKey ? String(opts.eventKey) : null;
    if(eventKey && s.xpAwardedEvents[eventKey]){
      return {
        added: 0,
        duplicate: true,
        eventKey: eventKey,
        level: s.level,
        xp: s.xp,
        xpMax: s.xpMax,
        totalXp: s.totalXp
      };
    }

    if(eventKey){
      s.xpAwardedEvents[eventKey] = true;
    }

    if(s.level >= LEVEL_CONFIG.maxLevel){
      s.xp = 0;
      s.xpMax = 0;
      return {
        added: 0,
        maxLevel: true,
        reason: reason || "xp",
        level: s.level,
        xp: s.xp,
        xpMax: s.xpMax,
        totalXp: s.totalXp,
        levelsGained: [],
        coinsGained: 0,
        capacityBefore: getCapacity(s),
        capacityAfter: getCapacity(s),
        capacityGained: 0
      };
    }

    var levelBefore = s.level;
    var capacityBefore = getCapacity(s);
    s.xp += gain;
    s.totalXp += gain;

    var levelsGained = [];
    var coinsGained = 0;

    while(s.level < LEVEL_CONFIG.maxLevel && s.xp >= s.xpMax && s.xpMax > 0){
      s.xp -= s.xpMax;
      s.level += 1;
      s.xpMax = LEVEL_CONFIG.xpForNextLevel(s.level);

      var rewardCoins = 0;
      if(!s.xpRewardedLevels[s.level]){
        s.xpRewardedLevels[s.level] = true;
        var reward = LEVEL_CONFIG.getLevelReward(s.level);
        rewardCoins = Math.max(0, Math.floor(Number(reward && reward.coins) || 0));
        if(rewardCoins > 0){
          s.coins = (Number(s.coins) || 0) + rewardCoins;
          coinsGained += rewardCoins;
        }
      }

      levelsGained.push({
        level: s.level,
        coins: rewardCoins
      });
    }

    if(s.level >= LEVEL_CONFIG.maxLevel){
      s.level = LEVEL_CONFIG.maxLevel;
      s.xp = 0;
      s.xpMax = 0;
    }

    var capacityAfter = syncCapacity(s);
    var capacityGained = Math.max(0, capacityAfter - capacityBefore);

    var result = {
      added: gain,
      reason: reason || "xp",
      eventKey: eventKey,
      levelBefore: levelBefore,
      level: s.level,
      xp: s.xp,
      xpMax: s.xpMax,
      totalXp: s.totalXp,
      maxLevel: s.level >= LEVEL_CONFIG.maxLevel,
      levelsGained: levelsGained,
      coinsGained: coinsGained,
      capacityBefore: capacityBefore,
      capacityAfter: capacityAfter,
      capacityGained: capacityGained,
      silent: !!opts.silent
    };

    if(!opts.silent){
      emit(result);
    }

    return result;
  }

  function awardFeedEat(s, fish, food, opts){
    if(!s || !fish || !food) return { added: 0, invalid: true };
    return addXp(s, LEVEL_CONFIG.xpRewards.feedEat, "feed_eat", opts);
  }

  function awardPetFish(s, pet, opts){
    if(!s || !pet) return { added: 0, invalid: true };
    return addXp(s, LEVEL_CONFIG.xpRewards.petFish, "pet_fish", opts);
  }

  function awardBabyMaturation(s, pet, opts){
    if(!s || !pet || !pet.id) return { added: 0, invalid: true };
    var merged = Object.assign({}, opts || {}, { eventKey: "mature:" + pet.id });
    return addXp(s, LEVEL_CONFIG.xpRewards.babyMature, "baby_mature", merged);
  }

  function awardNewSpecies(s, speciesId, opts){
    if(!s || (speciesId === undefined || speciesId === null)) return { added: 0, invalid: true };
    var merged = Object.assign({}, opts || {}, { eventKey: "species:" + String(speciesId) });
    return addXp(s, LEVEL_CONFIG.xpRewards.newSpecies, "new_species", merged);
  }

  function awardPlantPurchase(s, plantId, opts){
    if(!s) return { added: 0, invalid: true };
    return addXp(s, LEVEL_CONFIG.xpRewards.buyPlant, "buy_plant", opts);
  }

  function awardDecorPurchase(s, decorId, opts){
    if(!s) return { added: 0, invalid: true };
    return addXp(s, LEVEL_CONFIG.xpRewards.buyDecor, "buy_decor", opts);
  }

  function getProgressInfo(s){
    ensureState(s);
    var isMax = s.level >= LEVEL_CONFIG.maxLevel;
    var pct = isMax ? 100 : (s.xpMax > 0 ? Math.max(0, Math.min(100, (s.xp / s.xpMax) * 100)) : 0);
    return {
      level: s.level,
      maxLevel: LEVEL_CONFIG.maxLevel,
      isMaxLevel: isMax,
      xp: s.xp,
      xpMax: s.xpMax,
      totalXp: s.totalXp,
      percent: pct,
      capacity: getCapacity(s),
      levelCapacity: LEVEL_CONFIG.capacityForLevel(s.level),
      purchasedSlots: s.purchasedSlots || 0
    };
  }

  function getRequiredLevel(category, id){
    var map = LEVEL_CONFIG.unlocks && LEVEL_CONFIG.unlocks[category];
    if(!map || map[id] === undefined) return 1;
    return Math.max(1, Math.floor(Number(map[id]) || 1));
  }

  function isUnlocked(s, category, id){
    var lvl = s ? toSafeInt(s.level, 1, 1, LEVEL_CONFIG.maxLevel) : 1;
    return lvl >= getRequiredLevel(category, id);
  }

  function onEvent(fn){
    if(typeof fn === "function" && listeners.indexOf(fn) === -1){
      listeners.push(fn);
    }
    return function(){
      listeners = listeners.filter(function(x){ return x !== fn; });
    };
  }

  global.LEVEL_CONFIG = LEVEL_CONFIG;
  global.AquariumLevelSystem = {
    LEVEL_CONFIG: LEVEL_CONFIG,
    ensureState: ensureState,
    getCapacity: getCapacity,
    syncCapacity: syncCapacity,
    addXp: addXp,
    awardFeedEat: awardFeedEat,
    awardPetFish: awardPetFish,
    awardBabyMaturation: awardBabyMaturation,
    awardNewSpecies: awardNewSpecies,
    awardPlantPurchase: awardPlantPurchase,
    awardDecorPurchase: awardDecorPurchase,
    getProgressInfo: getProgressInfo,
    getRequiredLevel: getRequiredLevel,
    isUnlocked: isUnlocked,
    onEvent: onEvent
  };
})(window);
